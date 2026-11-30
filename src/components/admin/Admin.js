import React, { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faBell,
    faCheck,
    faClipboardList,
    faEyeSlash,
    faPen,
    faPlus,
    faStore,
    faTrash,
} from "@fortawesome/free-solid-svg-icons";
import './Admin.css'
import { db, storage } from '@/firebase';
import { collection, getDocs, deleteDoc, doc, orderBy, query, updateDoc } from 'firebase/firestore';
import { useNavigate, useSearchParams } from "react-router-dom";
import { getListingPath } from "@/helpers/listing-links";
import Modal from '@components/utils/modal/Modal';
import { ref, deleteObject, listAll } from "firebase/storage";
import * as Sentry from "@sentry/react";
import {
    AD_STATUS,
    AD_STATUS_LABELS,
    getAdStatus,
    isAdPending,
} from '@/helpers/ad-approval';
import {
    markAdNotificationsRead,
    markOrderNotificationsRead,
    dismissAdminNotificationsForAd,
    cleanupOrphanAdminNotifications,
} from '@/helpers/admin-notifications';
import {
    getOrphanAdminNotifications,
    isStoreOrderNotification,
} from '@/helpers/admin-notification-helpers';
import useAdminNotifications from '@/hooks/useAdminNotifications';
import ListingCardMedia from '@/components/pets/ListingCardMedia';
import { extendAdsToThreeMonthDuration } from '@/helpers/ad-listing-duration-migrate';
import { needsListingDurationExtension } from '@/helpers/ad-listing-duration';
import { getStoreProductTitle, isStoreListing } from '@/helpers/store-product';

const SPONSOR_LABELS = {
    gold: "זהב",
    silver: "כסף",
    bronze: "ארד",
};

const Admin = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [sponsors, setSponsors] = useState([]);
    const [isModalVisible, setIsModalVisible] = useState(false);
    const [adToDelete, setAdToDelete] = useState(null);
    const [isModalDeleteAdVisible, setIsModalDeleteAdVisible] = useState(false);
    const [sponsorToDelete, setSponsorToDelete] = useState(null);
    const [refresh, setRefresh] = useState(false);
    const tabFromUrl = searchParams.get("tab");
    const [activeTab, setActiveTab] = useState(
        ["products", "ads", "sponsors"].includes(tabFromUrl) ? tabFromUrl : "products"
    );
    const [ads, setAds] = useState([])
    const [adStatusFilter, setAdStatusFilter] = useState("pending")
    const { notifications: adminNotifications } =
        useAdminNotifications(true);

    useEffect(() => {
        if (["products", "ads", "sponsors"].includes(tabFromUrl) && tabFromUrl !== activeTab) {
            setActiveTab(tabFromUrl);
            if (tabFromUrl === "ads") setAdStatusFilter("pending");
        }
    }, [tabFromUrl, activeTab]);

    const selectTab = (tab) => {
        setActiveTab(tab);
        const next = new URLSearchParams(searchParams);
        next.set("tab", tab);
        setSearchParams(next, { replace: true });
    };

    useEffect(() => {
        const fetchSponsors = async () => {
            try {
                const goldCollectionRef = collection(db, 'sponsors');
                const querySnapshot = await getDocs(goldCollectionRef);

                const fetchedSponsors = querySnapshot.docs.map(docSnap => ({
                    id: docSnap.id,
                    ...docSnap.data()
                }));

                setSponsors(fetchedSponsors);

            } catch (error) {
                console.error("Error fetching sponsors:", error);
                Sentry.captureException(`Error fetching sponsors`, {
                    tags: {
                        component: "Admin"
                    },
                    extra: {
                        info: error
                    }
                });
            }
        };

        const fetchAds = async () => {
            try {
                const adsRef = collection(db, "ads");
                const q = query(adsRef, orderBy("createdAt", "desc"));
                const querySnapshot = await getDocs(q);

                const fetchedAds = querySnapshot.docs.map((docSnap) => ({
                    id: docSnap.id,
                    ...docSnap.data()
                }));

                setAds(fetchedAds);

                // One-shot: extend legacy 1-month listings to 3 months.
                if (fetchedAds.some(needsListingDurationExtension)) {
                    extendAdsToThreeMonthDuration(db, fetchedAds)
                        .then((result) => {
                            if (result?.updated) setRefresh((prev) => !prev);
                        })
                        .catch((error) => {
                            console.warn("Listing duration migration failed", error);
                        });
                }

            } catch (error) {
                console.error("Error fetching ads:", error);
                Sentry.captureException(`Error fetching ads`, {
                    tags: {
                        component: "Admin"
                    },
                    extra: {
                        info: error
                    }
                });
            }
        };

        fetchSponsors()
        fetchAds()
    }, [refresh])

    const marketplaceAds = useMemo(
        () => ads.filter((ad) => !isStoreListing(ad)),
        [ads]
    );

    const storeProducts = useMemo(
        () => ads.filter((ad) => isStoreListing(ad)),
        [ads]
    );

    const filteredAds = useMemo(() => {
        if (adStatusFilter === "all") return marketplaceAds;
        return marketplaceAds.filter((ad) => getAdStatus(ad) === adStatusFilter);
    }, [marketplaceAds, adStatusFilter]);

    const storeCount = storeProducts.length;

    const pendingCount = useMemo(
        () => marketplaceAds.filter((ad) => isAdPending(ad)).length,
        [marketplaceAds]
    );

    const visibleNotifications = useMemo(
        () =>
            adminNotifications.filter(
                (notification) =>
                    !getOrphanAdminNotifications([notification], ads).length
            ),
        [adminNotifications, ads]
    );

    const orderNotifications = useMemo(
        () => visibleNotifications.filter((n) => isStoreOrderNotification(n)),
        [visibleNotifications]
    );
    const publishNotifications = useMemo(
        () => visibleNotifications.filter((n) => !isStoreOrderNotification(n)),
        [visibleNotifications]
    );

    const visibleNotificationCount = visibleNotifications.length;

    useEffect(() => {
        if (!ads.length && !adminNotifications.length) return undefined;
        const orphans = getOrphanAdminNotifications(adminNotifications, ads);
        if (!orphans.length) return undefined;
        cleanupOrphanAdminNotifications(adminNotifications, ads).catch(() => null);
        return undefined;
    }, [ads, adminNotifications]);

    const deleteSponsorFromFirebase = async (sponsorId) => {
        try {
            const adDocRef = doc(db, 'sponsors', sponsorId);
            await deleteDoc(adDocRef);

            const imageRef = ref(storage, `sponsors/${sponsorId}`);

            await deleteObject(imageRef);
        } catch (error) {
            console.error("Error deleting sponsor:", error);
            Sentry.captureException(`Error deleting sponsor`, {
                tags: {
                    component: "Admin"
                },
                extra: {
                    info: error
                }
            });
        }
    };

    const deleteAdFromFirebase = async (adId) => {
        try {
            const adDocRef = doc(db, 'ads', adId);
            await deleteDoc(adDocRef);
            await dismissAdminNotificationsForAd(adId);

            const imagesRef = ref(storage, `ads/${adId}`);

            const listResult = await listAll(imagesRef);
            const deletePromises = listResult.items.map((fileRef) => deleteObject(fileRef));

            await Promise.all(deletePromises);
        } catch (error) {
            console.error("Error deleting ad:", error);
            Sentry.captureException(`Error deleting ad`, {
                tags: {
                    component: "Admin"
                },
                extra: {
                    info: error
                }
            });
        }
    };

    const updateAdStatus = async (adId, status) => {
        try {
            await updateDoc(doc(db, "ads", adId), {
                status,
                reviewedAt: new Date(),
            });
            await markAdNotificationsRead(adId);
            setRefresh((prev) => !prev);
        } catch (error) {
            console.error("Error updating ad status:", error);
            Sentry.captureException(`Error updating ad status`, {
                tags: {
                    component: "Admin"
                },
                extra: {
                    info: error
                }
            });
        }
    };

    const closeModal = () => {
        setIsModalVisible(false)
        setSponsorToDelete(null);
    };

    const closeModalDeleteAd = () => {
        setIsModalDeleteAdVisible(false)
        setAdToDelete(null);
    };

    const handleDeleteButtonModal = () => {
        try {
            deleteSponsorFromFirebase(sponsorToDelete?.id)
            setRefresh(prev => !prev);
        } catch (err) {
            console.log(err)
        }
        closeModal()
    }

    const handleDeleteAdButtonModal = async () => {
        try {
            await deleteAdFromFirebase(adToDelete?.id)
            setRefresh(prev => !prev);
        } catch (err) {
            console.log(err)
        }
        closeModalDeleteAd()
    };

    const handleDeleteButton = (sponsor) => {
        setIsModalVisible(true)
        setSponsorToDelete(sponsor);
    }

    const handleDeleteAdButton = (ad) => {
        setIsModalDeleteAdVisible(true)
        setAdToDelete(ad);
    }

    const getAdCardTitle = (ad) =>
        isStoreListing(ad)
            ? getStoreProductTitle(ad)
            : ad.title || ad.name || ad.breed || ad.seed_type || ad.accessory || ad.category || "מודעה";

    return (
        <div className="admin-page" dir="rtl">
            <section className="account-hero admin-hero">
                <div className="account-hero-copy">
                    <span className="section-kicker">ניהול האתר</span>
                    <h1>אזור המנהל</h1>
                    <p>
                        המוצרים שלי בחנות, אישור מודעות, הזמנות ומעקב אחרי התראות —
                        הכל במקום אחד.
                    </p>
                </div>
                <div className="account-hero-actions">
                    <button
                        type="button"
                        className="account-primary-button"
                        onClick={() => {
                            selectTab("products");
                            navigate(`/publish_ad?category=${encodeURIComponent("חנות")}`);
                        }}
                    >
                        <FontAwesomeIcon icon={faStore} />
                        הוסף מוצר
                    </button>
                    <button
                        type="button"
                        className="account-secondary-button"
                        onClick={() => navigate('/admin/all-purchases')}
                    >
                        <FontAwesomeIcon icon={faClipboardList} />
                        טיפול הזמנות
                    </button>
                    {activeTab === "sponsors" && (
                        <button
                            type="button"
                            className="account-primary-button"
                            onClick={() => navigate('/admin/add-sponsor')}
                        >
                            <FontAwesomeIcon icon={faPlus} />
                            הוסף ספונסור
                        </button>
                    )}
                </div>
            </section>

            <section className="account-stats" aria-label="סיכום ניהול">
                <div>
                    <strong>{storeCount}</strong>
                    <span>מוצרים בחנות</span>
                </div>
                <div>
                    <strong>{pendingCount}</strong>
                    <span>פרסום ממתין</span>
                </div>
                <div>
                    <strong>{marketplaceAds.length}</strong>
                    <span>מודעות באתר</span>
                </div>
                <div>
                    <strong>{visibleNotificationCount}</strong>
                    <span>התראות חדשות</span>
                </div>
            </section>

            {orderNotifications.length > 0 && (
                <section className="admin-notifications-panel admin-notifications-panel--orders">
                    <h2>
                        <FontAwesomeIcon icon={faClipboardList} />
                        טיפול הזמנות ({orderNotifications.length})
                    </h2>
                    <p className="admin-notifications-hint">
                        הזמנות חדשות מהחנות — לחיצה פותחת את ניהול ההזמנות (לא את העגלה).
                    </p>
                    {orderNotifications.map((notification) => (
                        <button
                            key={notification.id}
                            type="button"
                            className="admin-notification-item"
                            onClick={() => {
                                markOrderNotificationsRead(notification.orderId).catch(() => null);
                                navigate(
                                    `/admin/all-purchases?orderId=${encodeURIComponent(
                                        notification.orderId
                                    )}`
                                );
                            }}
                        >
                            <strong>{notification.title}</strong>
                            <span>{notification.category || "טיפול הזמנות"}</span>
                            {notification.location && <span>{notification.location}</span>}
                            <span className="admin-notification-cta">פתח לטיפול בהזמנה</span>
                        </button>
                    ))}
                </section>
            )}

            {publishNotifications.length > 0 && (
                <section className="admin-notifications-panel admin-notifications-panel--publish">
                    <h2>
                        <FontAwesomeIcon icon={faBell} />
                        פרסום לאישור ({publishNotifications.length})
                    </h2>
                    <p className="admin-notifications-hint">
                        מודעות ומוצרים שממתינים לאישור פרסום באתר.
                    </p>
                    {publishNotifications.map((notification) => (
                        <button
                            key={notification.id}
                            type="button"
                            className="admin-notification-item"
                            onClick={() => {
                                selectTab("ads");
                                setAdStatusFilter("pending");
                                const matchedAd = ads.find((ad) => ad.id === notification.adId);
                                if (matchedAd) {
                                    markAdNotificationsRead(notification.adId).catch(() => null);
                                    navigate(getListingPath(matchedAd), { state: { ad: matchedAd } });
                                    return;
                                }
                                dismissAdminNotificationsForAd(notification.adId).catch(() => null);
                            }}
                        >
                            <strong>{notification.title}</strong>
                            <span>{notification.category || "פרסום"}</span>
                            {notification.location && <span>{notification.location}</span>}
                            <span className="admin-notification-cta">לאישור פרסום</span>
                        </button>
                    ))}
                </section>
            )}

            <section className="account-panel">
                <div className="admin-tabs">
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === "products" ? "active" : ""}`}
                        onClick={() => selectTab("products")}
                    >
                        המוצרים שלי
                        {storeCount > 0 && (
                            <span className="admin-tab-badge">{storeCount}</span>
                        )}
                    </button>
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === "ads" ? "active" : ""}`}
                        onClick={() => selectTab("ads")}
                    >
                        מודעות / פרסום
                        {pendingCount > 0 && <span className="admin-tab-badge">{pendingCount}</span>}
                    </button>
                    <button
                        type="button"
                        className={`admin-tab ${activeTab === "sponsors" ? "active" : ""}`}
                        onClick={() => selectTab("sponsors")}
                    >
                        ספונסורים
                    </button>
                </div>

                {activeTab === "products" ? (
                    storeProducts.length > 0 ? (
                        <div className="account-card-list">
                            {storeProducts.map((ad) => {
                                const status = getAdStatus(ad);
                                const title = getAdCardTitle(ad);
                                const image =
                                    ad.photos?.[0] || require("@/assets/no-image.jpg");

                                return (
                                    <article
                                        key={ad.id}
                                        className="account-card account-card--store"
                                    >
                                        <button
                                            type="button"
                                            className="account-card-image"
                                            onClick={() =>
                                                navigate(getListingPath(ad), {
                                                    state: { ad },
                                                })
                                            }
                                        >
                                            <ListingCardMedia src={image} alt={title} />
                                        </button>
                                        <div className="account-card-body">
                                            <span className="account-status account-status--store">
                                                מוצר בחנות
                                            </span>
                                            <span
                                                className={`account-status account-status--${status}`}
                                            >
                                                {AD_STATUS_LABELS[status]}
                                            </span>
                                            <h3>{title}</h3>
                                            <p className="account-card-meta">
                                                {ad.accessory
                                                    ? `קטגוריה · ${ad.accessory}`
                                                    : "חנות Petzo"}
                                            </p>
                                            {ad.price ? (
                                                <strong className="account-card-price">
                                                    ₪{ad.price}
                                                </strong>
                                            ) : null}
                                        </div>
                                        <div className="account-card-actions">
                                            {status === AD_STATUS.PENDING && (
                                                <button
                                                    type="button"
                                                    className="account-action account-action--approve"
                                                    onClick={() =>
                                                        updateAdStatus(
                                                            ad.id,
                                                            AD_STATUS.APPROVED
                                                        )
                                                    }
                                                >
                                                    <FontAwesomeIcon icon={faCheck} />
                                                    פרסם בחנות
                                                </button>
                                            )}
                                            {status === AD_STATUS.APPROVED && (
                                                <button
                                                    type="button"
                                                    className="account-action account-action--reject"
                                                    onClick={() =>
                                                        updateAdStatus(
                                                            ad.id,
                                                            AD_STATUS.REJECTED
                                                        )
                                                    }
                                                >
                                                    <FontAwesomeIcon icon={faEyeSlash} />
                                                    הסתר מהחנות
                                                </button>
                                            )}
                                            {status === AD_STATUS.REJECTED && (
                                                <button
                                                    type="button"
                                                    className="account-action account-action--approve"
                                                    onClick={() =>
                                                        updateAdStatus(
                                                            ad.id,
                                                            AD_STATUS.APPROVED
                                                        )
                                                    }
                                                >
                                                    <FontAwesomeIcon icon={faCheck} />
                                                    החזר לחנות
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="account-action account-action--update"
                                                onClick={() =>
                                                    navigate("/profile/update_ad", {
                                                        state: { ad },
                                                    })
                                                }
                                            >
                                                <FontAwesomeIcon icon={faPen} />
                                                ערוך מוצר
                                            </button>
                                            <button
                                                type="button"
                                                className="account-action account-action--delete"
                                                onClick={() => handleDeleteAdButton(ad)}
                                            >
                                                <FontAwesomeIcon icon={faTrash} />
                                                מחק מוצר
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="account-empty">
                            <h3>עדיין אין מוצרים בחנות</h3>
                            <p>הוסיפו את המוצר הראשון — והוא יופיע כאן תחת ״המוצרים שלי״.</p>
                            <button
                                type="button"
                                className="account-primary-button"
                                onClick={() =>
                                    navigate(
                                        `/publish_ad?category=${encodeURIComponent("חנות")}`
                                    )
                                }
                            >
                                <FontAwesomeIcon icon={faStore} />
                                הוסף מוצר
                            </button>
                        </div>
                    )
                ) : activeTab === "sponsors" ? (
                    sponsors.length > 0 ? (
                        <div className="account-card-list">
                            {sponsors.map((sponsor) => (
                                <article
                                    key={sponsor.id}
                                    className={`account-card sponsor-tier sponsor-tier--${sponsor.sponsor}`}
                                >
                                    {sponsor.photo && (
                                        <div className="account-card-image">
                                            <img src={sponsor.photo} alt={sponsor.sponsor} />
                                        </div>
                                    )}
                                    <div className="account-card-body">
                                        <span className={`account-status sponsor-status--${sponsor.sponsor}`}>
                                            {SPONSOR_LABELS[sponsor.sponsor] || sponsor.sponsor}
                                        </span>
                                        <h3>{sponsor.link}</h3>
                                        <p className="account-card-meta">
                                            <a href={sponsor.link} target="_blank" rel="noopener noreferrer">
                                                פתיחת הקישור
                                            </a>
                                        </p>
                                    </div>
                                    <div className="account-card-actions">
                                        <button
                                            type="button"
                                            className="account-action account-action--delete"
                                            onClick={() => handleDeleteButton(sponsor)}
                                        >
                                            <FontAwesomeIcon icon={faTrash} />
                                            מחק
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className="account-empty">
                            <h3>אין ספונסורים עדיין</h3>
                            <p>אפשר להוסיף ספונסור חדש מתי שתרצו.</p>
                        </div>
                    )
                ) : (
                    <>
                        <div className="admin-filters">
                            {[
                                { value: "pending", label: `ממתינות (${pendingCount})` },
                                { value: "approved", label: "מאושרות" },
                                { value: "rejected", label: "נדחות" },
                                { value: "all", label: "הכל" },
                            ].map((filter) => (
                                <button
                                    key={filter.value}
                                    type="button"
                                    className={`admin-filter ${adStatusFilter === filter.value ? "active" : ""}`}
                                    onClick={() => setAdStatusFilter(filter.value)}
                                >
                                    {filter.label}
                                </button>
                            ))}
                        </div>

                        {filteredAds.length > 0 ? (
                            <div className="account-card-list">
                                {filteredAds.map((ad) => {
                                    const status = getAdStatus(ad);
                                    const title = getAdCardTitle(ad);
                                    const image = ad.photos?.[0] || require('@/assets/no-image.jpg');

                                    return (
                                        <article key={ad.id} className="account-card">
                                            <button
                                                type="button"
                                                className="account-card-image"
                                                onClick={() => navigate(getListingPath(ad), { state: { ad } })}
                                            >
                                                <ListingCardMedia src={image} alt={title} />
                                            </button>
                                            <div className="account-card-body">
                                                <span className={`account-status account-status--${status}`}>
                                                    {AD_STATUS_LABELS[status]}
                                                </span>
                                                <h3>{title}</h3>
                                                <p className="account-card-meta">
                                                    {`${ad.category}${ad.location ? ` · ${ad.location}` : ""}`}
                                                </p>
                                                {ad.price ? <strong className="account-card-price">₪{ad.price}</strong> : null}
                                            </div>
                                            <div className="account-card-actions">
                                                {status === AD_STATUS.PENDING && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="account-action account-action--approve"
                                                            onClick={() => updateAdStatus(ad.id, AD_STATUS.APPROVED)}
                                                        >
                                                            <FontAwesomeIcon icon={faCheck} />
                                                            אשר
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="account-action account-action--reject"
                                                            onClick={() => updateAdStatus(ad.id, AD_STATUS.REJECTED)}
                                                        >
                                                            <FontAwesomeIcon icon={faEyeSlash} />
                                                            דחה
                                                        </button>
                                                    </>
                                                )}
                                                {status === AD_STATUS.REJECTED && (
                                                    <button
                                                        type="button"
                                                        className="account-action account-action--approve"
                                                        onClick={() => updateAdStatus(ad.id, AD_STATUS.APPROVED)}
                                                    >
                                                        <FontAwesomeIcon icon={faCheck} />
                                                        אשר
                                                    </button>
                                                )}
                                                {status === AD_STATUS.APPROVED && (
                                                    <button
                                                        type="button"
                                                        className="account-action account-action--reject"
                                                        onClick={() => updateAdStatus(ad.id, AD_STATUS.REJECTED)}
                                                    >
                                                        <FontAwesomeIcon icon={faEyeSlash} />
                                                        הסתר
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="account-action account-action--delete"
                                                    onClick={() => handleDeleteAdButton(ad)}
                                                >
                                                    <FontAwesomeIcon icon={faTrash} />
                                                    מחק
                                                </button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="account-empty">
                                <h3>לא נמצאו מודעות</h3>
                                <p>נסו לשנות את הסינון או להמתין למודעות חדשות.</p>
                            </div>
                        )}
                    </>
                )}
            </section>

            <Modal isVisible={isModalVisible} title="מחיקת ספונסור" onClose={closeModal}>
                <div className="modal-content-custom">
                    <p>האם אתה בטוח שברצונך למחוק את ספונסור זה?</p>
                    <div className="modal-buttons-custom">
                        <button className="cancel-button" onClick={closeModal}>ביטול</button>
                        <button className="confirm-delete-button" onClick={handleDeleteButtonModal}>מחק</button>
                    </div>
                </div>
            </Modal>

            <Modal
                isVisible={isModalDeleteAdVisible}
                title={
                    adToDelete && isStoreListing(adToDelete)
                        ? "מחיקת מוצר"
                        : "מחיקת מודעה"
                }
                onClose={closeModalDeleteAd}
            >
                <div className="modal-content-custom">
                    <p>
                        {adToDelete && isStoreListing(adToDelete)
                            ? "למחוק את המוצר מהחנות?"
                            : "האם אתה בטוח שברצונך למחוק את מודעה זה?"}
                    </p>
                    <div className="modal-buttons-custom">
                        <button className="cancel-button" onClick={closeModalDeleteAd}>ביטול</button>
                        <button className="confirm-delete-button" onClick={handleDeleteAdButtonModal}>מחק</button>
                    </div>
                </div>
            </Modal>
        </div>
    )
}

export default Admin;
