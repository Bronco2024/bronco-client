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
    // Empty = hub only (clearer landing). URL ?tab= opens a work section.
    const [activeTab, setActiveTab] = useState(
        ["products", "ads", "sponsors"].includes(tabFromUrl) ? tabFromUrl : ""
    );
    const [ads, setAds] = useState([])
    const [adStatusFilter, setAdStatusFilter] = useState("pending")
    const { notifications: adminNotifications } =
        useAdminNotifications(true);

    useEffect(() => {
        if (["products", "ads", "sponsors"].includes(tabFromUrl)) {
            if (tabFromUrl !== activeTab) {
                setActiveTab(tabFromUrl);
                if (tabFromUrl === "ads") setAdStatusFilter("pending");
            }
            return;
        }
        if (activeTab) setActiveTab("");
    }, [tabFromUrl, activeTab]);

    const selectTab = (tab) => {
        setActiveTab(tab);
        const next = new URLSearchParams(searchParams);
        if (tab) next.set("tab", tab);
        else next.delete("tab");
        setSearchParams(next, { replace: true });
        if (tab === "ads") setAdStatusFilter("pending");
    };

    const workTitle =
        activeTab === "products"
            ? "החנות שלי"
            : activeTab === "ads"
              ? "פרסום לאישור"
              : activeTab === "sponsors"
                ? "ספונסורים"
                : "";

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
            <header className="admin-hub-header">
                <p className="admin-hub-brand">Petzo</p>
                <h1>אזור המנהל</h1>
                <p>בחרו מה לטפל בו — הזמנות, פרסום, או החנות.</p>
            </header>

            <section className="admin-hub-grid" aria-label="תפריט מנהל">
                <button
                    type="button"
                    className="admin-hub-card admin-hub-card--orders"
                    onClick={() => navigate("/admin/all-purchases")}
                >
                    <FontAwesomeIcon icon={faClipboardList} />
                    <strong>טיפול הזמנות</strong>
                    <span>הזמנות מהחנות — עדכון סטטוס ומשלוח</span>
                    {orderNotifications.length > 0 ? (
                        <em>{orderNotifications.length} חדשות</em>
                    ) : (
                        <em className="is-quiet">פתח לוח הזמנות</em>
                    )}
                </button>

                <button
                    type="button"
                    className={`admin-hub-card admin-hub-card--publish${activeTab === "ads" ? " is-active" : ""}`}
                    onClick={() => selectTab("ads")}
                >
                    <FontAwesomeIcon icon={faBell} />
                    <strong>פרסום</strong>
                    <span>אישור או דחייה של מודעות חדשות</span>
                    {pendingCount > 0 ? (
                        <em>{pendingCount} ממתינות</em>
                    ) : (
                        <em className="is-quiet">אין ממתינות</em>
                    )}
                </button>

                <button
                    type="button"
                    className={`admin-hub-card admin-hub-card--store${activeTab === "products" ? " is-active" : ""}`}
                    onClick={() => selectTab("products")}
                >
                    <FontAwesomeIcon icon={faStore} />
                    <strong>החנות שלי</strong>
                    <span>מוצרים בחנות Petzo — הוספה ועריכה</span>
                    <em className="is-quiet">{storeCount} מוצרים</em>
                </button>

                <button
                    type="button"
                    className={`admin-hub-card admin-hub-card--muted${activeTab === "sponsors" ? " is-active" : ""}`}
                    onClick={() => selectTab("sponsors")}
                >
                    <FontAwesomeIcon icon={faPlus} />
                    <strong>ספונסורים</strong>
                    <span>ניהול ספונסורים באתר</span>
                    <em className="is-quiet">{sponsors.length} פעילים</em>
                </button>
            </section>

            {visibleNotificationCount > 0 && (
                <section className="admin-todo" aria-label="דורש טיפול">
                    <h2>דורש טיפול עכשיו</h2>
                    <ul className="admin-todo-list">
                        {orderNotifications.map((notification) => (
                            <li key={notification.id}>
                                <button
                                    type="button"
                                    className="admin-todo-item"
                                    onClick={() => {
                                        markOrderNotificationsRead(notification.orderId).catch(
                                            () => null
                                        );
                                        navigate(
                                            `/admin/all-purchases?orderId=${encodeURIComponent(
                                                notification.orderId
                                            )}`
                                        );
                                    }}
                                >
                                    <span className="admin-todo-tag admin-todo-tag--order">
                                        הזמנה
                                    </span>
                                    <strong>{notification.title}</strong>
                                    <span className="admin-todo-cta">לטיפול</span>
                                </button>
                            </li>
                        ))}
                        {publishNotifications.map((notification) => (
                            <li key={notification.id}>
                                <button
                                    type="button"
                                    className="admin-todo-item"
                                    onClick={() => {
                                        selectTab("ads");
                                        const matchedAd = ads.find(
                                            (ad) => ad.id === notification.adId
                                        );
                                        if (matchedAd) {
                                            markAdNotificationsRead(notification.adId).catch(
                                                () => null
                                            );
                                            navigate(getListingPath(matchedAd), {
                                                state: { ad: matchedAd },
                                            });
                                            return;
                                        }
                                        dismissAdminNotificationsForAd(notification.adId).catch(
                                            () => null
                                        );
                                    }}
                                >
                                    <span className="admin-todo-tag admin-todo-tag--publish">
                                        פרסום
                                    </span>
                                    <strong>{notification.title}</strong>
                                    <span className="admin-todo-cta">לאישור</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {activeTab ? (
            <section className="account-panel admin-work">
                <div className="admin-work-head">
                    <div>
                        <p className="admin-work-kicker">עבודה</p>
                        <h2>{workTitle}</h2>
                    </div>
                    <div className="admin-work-actions">
                        {activeTab === "products" && (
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
                        )}
                        {activeTab === "sponsors" && (
                            <button
                                type="button"
                                className="account-primary-button"
                                onClick={() => navigate("/admin/add-sponsor")}
                            >
                                <FontAwesomeIcon icon={faPlus} />
                                הוסף ספונסור
                            </button>
                        )}
                        <button
                            type="button"
                            className="admin-work-close"
                            onClick={() => selectTab("")}
                        >
                            סגור
                        </button>
                    </div>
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
            ) : null}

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
