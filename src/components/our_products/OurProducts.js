import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  where,
} from "firebase/firestore";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCartPlus,
  faCreditCard,
  faMinus,
  faPlus,
  faShoppingBag,
  faTrash,
  faTruckFast,
} from "@fortawesome/free-solid-svg-icons";
import { db } from "@/firebase";
import { mapApprovedAdsFromSnapshot } from "@/helpers/ad-approval";
import { IsDateNowGreaterThanAdDate } from "@components/utils/constants/Functions";
import { getListingPath } from "@/helpers/listing-links";
import { toCartProduct } from "@/helpers/cart-helpers";
import { showCartAddedToast } from "@/helpers/cart-toast";
import { saveGuestCart } from "@/helpers/guest-cart";
import { updateUserCart } from "@/helpers/firebase-helpers";
import {
  addItem,
  decreaseQuantity,
  increaseQuantity,
  removeItem,
} from "@/redux/cartSlice";
import { useAuth } from "@/context/AuthProvider";
import ListingCardMedia from "@/components/pets/ListingCardMedia";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME, SITE_URL } from "@/data/site-config";
import { STORE_CATEGORY } from "@/data/pets";
import { groupStoreProductsByAnimal } from "@/helpers/store-product";
import "./OurProducts.css";

/** Store inventory is usually small — load enough for animal sections. */
const STORE_FETCH_LIMIT = 120;

const formatPrice = (price) => {
  if (price === undefined || price === null || price === "") return "";
  if (typeof price === "number") return `₪${price.toLocaleString("he-IL")}`;
  const trimmed = String(price).trim();
  if (!trimmed) return "";
  if (trimmed.includes("₪")) return trimmed;
  const numeric = Number(trimmed.replace(/[^\d.-]/g, ""));
  if (Number.isFinite(numeric)) return `₪${numeric.toLocaleString("he-IL")}`;
  return trimmed;
};

const getProductTitle = (ad) =>
  ad.title || ad.name || ad.accessory || ad.category || "מוצר";

const OurProducts = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cart = useSelector((state) => state.cart.items);
  const cartQuantity = useSelector((state) => state.cart.totalQuantity);
  const { currentUser } = useAuth();

  const [adList, setAdList] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const categoryFilter = "חנות";

  useSeo({
    title: `חנות | ${SITE_NAME}`,
    description:
      "חנות Petzo — מוצרים לפי סוג חיה, תשלום באתר ומשלוח עד הבית.",
    url: `${SITE_URL}${STORE_CATEGORY.path}`,
  });

  const fetchAds = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const collectionRef = collection(db, "ads");
    const runQuery = async () => {
      const q = query(
        collectionRef,
        where("category", "==", categoryFilter),
        orderBy("createdAt", "desc"),
        limit(STORE_FETCH_LIMIT)
      );
      return getDocs(q);
    };

    try {
      let querySnapshot;
      try {
        querySnapshot = await runQuery();
      } catch (firstError) {
        console.warn("Store products fetch failed, retrying", firstError);
        await new Promise((resolve) => setTimeout(resolve, 600));
        querySnapshot = await runQuery();
      }
      const items = mapApprovedAdsFromSnapshot(querySnapshot);
      setAdList(items);
    } catch (error) {
      console.error("Store products fetch failed", error);
      setAdList([]);
      setLoadError("לא הצלחנו לטעון את המוצרים. בדקו את החיבור ונסו שוב.");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    fetchAds();
  }, [fetchAds]);

  const persistCart = async (nextItems) => {
    saveGuestCart(nextItems);
    if (!currentUser?.uid) return;
    await updateUserCart(
      currentUser.uid,
      nextItems.map((item) => ({
        ...toCartProduct(item),
        quantity: item.quantity,
      }))
    ).catch(() => null);
  };

  const handleAddToCart = async (ad) => {
    setBusyId(ad.id);
    try {
      const product = toCartProduct(ad);
      dispatch(addItem(product));
      const existing = cart.find((item) => item.id === ad.id);
      const nextCart = existing
        ? cart.map((item) =>
            item.id === ad.id
              ? { ...item, quantity: item.quantity + 1 }
              : item
          )
        : [...cart, { ...product, quantity: 1 }];
      await persistCart(nextCart);
      showCartAddedToast({
        title: product.title || getProductTitle(ad),
        quantity: 1,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDecrease = async (ad) => {
    setBusyId(ad.id);
    try {
      dispatch(decreaseQuantity(ad.id));
      const nextCart = cart
        .map((item) =>
          item.id === ad.id ? { ...item, quantity: item.quantity - 1 } : item
        )
        .filter((item) => item.quantity > 0);
      await persistCart(nextCart);
    } finally {
      setBusyId(null);
    }
  };

  const handleIncrease = async (ad) => {
    setBusyId(ad.id);
    try {
      dispatch(increaseQuantity(ad.id));
      const nextCart = cart.map((item) =>
        item.id === ad.id ? { ...item, quantity: item.quantity + 1 } : item
      );
      await persistCart(nextCart);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (ad) => {
    setBusyId(ad.id);
    try {
      dispatch(removeItem(ad.id));
      await persistCart(cart.filter((item) => item.id !== ad.id));
    } finally {
      setBusyId(null);
    }
  };

  const visibleAds = useMemo(
    () =>
      adList.filter((ad) => !IsDateNowGreaterThanAdDate(ad.availableUntil)),
    [adList]
  );

  const animalSections = useMemo(
    () => groupStoreProductsByAnimal(visibleAds),
    [visibleAds]
  );

  const renderProductCard = (ad, index) => {
    const inCart = cart.find((item) => item.id === ad.id);
    const busy = busyId === ad.id;
    return (
      <article
        key={ad.id}
        className="store-card"
        style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
      >
        <button
          type="button"
          className="store-card-media"
          onClick={() => navigate(getListingPath(ad), { state: { ad } })}
        >
          <ListingCardMedia
            src={ad.photos?.[0] || ad.image}
            alt={getProductTitle(ad)}
            fit="cover"
          />
        </button>
        <div className="store-card-body">
          {ad.accessory && <p className="store-card-meta">{ad.accessory}</p>}
          <button
            type="button"
            className="store-card-title"
            onClick={() => navigate(getListingPath(ad), { state: { ad } })}
          >
            {getProductTitle(ad)}
          </button>
          <p className="store-card-price">{formatPrice(ad.price)}</p>

          {inCart ? (
            <div className="store-qty">
              <div className="store-qty-controls">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecrease(ad)}
                  aria-label="הפחת כמות"
                >
                  <FontAwesomeIcon icon={faMinus} />
                </button>
                <span>{inCart.quantity}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleIncrease(ad)}
                  aria-label="הוסף כמות"
                >
                  <FontAwesomeIcon icon={faPlus} />
                </button>
              </div>
              <button
                type="button"
                className="store-remove"
                disabled={busy}
                onClick={() => handleRemove(ad)}
              >
                <FontAwesomeIcon icon={faTrash} />
                הסר
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="store-add"
              disabled={busy}
              onClick={() => handleAddToCart(ad)}
            >
              <FontAwesomeIcon icon={faCartPlus} />
              הוסף לעגלה
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="store-page" dir="rtl">
      <section
        className="store-hero"
        style={{ backgroundImage: `url(${STORE_CATEGORY.image})` }}
        aria-labelledby="store-hero-title"
      >
        <div className="store-hero-veil" aria-hidden="true" />
        <div className="store-hero-inner">
          <p className="store-hero-brand">
            <picture>
              <source srcSet="/petzo-logo-mark.webp" type="image/webp" />
              <img
                src="/petzo-logo.jpg"
                alt=""
                width={52}
                height={48}
                decoding="async"
              />
            </picture>
            <span>{SITE_NAME}</span>
          </p>

          <h1 id="store-hero-title">
            החנות
            <span>לפי סוג החיה שלכם</span>
          </h1>

          <p className="store-hero-lead">
            בחרו חיה — וגלו מוצרים שמתאימים בדיוק לה, עם משלוח עד הבית.
          </p>

          <div className="store-hero-cta">
            <a className="store-hero-primary" href="#store-animals">
              לקטגוריות החיות
            </a>
            <Link className="store-hero-cart" to="/cart">
              <FontAwesomeIcon icon={faShoppingBag} />
              עגלה{cartQuantity > 0 ? ` (${cartQuantity})` : ""}
            </Link>
          </div>

          <ul className="store-hero-points">
            <li>
              <FontAwesomeIcon icon={faTruckFast} />
              משלוח עד הדלת
            </li>
            <li>
              <FontAwesomeIcon icon={faCreditCard} />
              תשלום מאובטח באתר
            </li>
          </ul>
        </div>
      </section>

      <section className="store-catalog" id="store-catalog">
        <div className="store-catalog-head">
          <div>
            <p className="store-catalog-kicker">החנות לפי חיה</p>
            <h2>מוצרים לפי סוג החיה</h2>
          </div>
          {cartQuantity > 0 && (
            <Link to="/cart" className="store-catalog-cart">
              לעגלה · {cartQuantity}
            </Link>
          )}
        </div>

        {loading ? (
          <div className="store-empty store-empty--loading" role="status">
            <h3>טוען מוצרים…</h3>
            <p>רגע, המוצרים בדרך למדף.</p>
          </div>
        ) : loadError ? (
          <div className="store-empty store-empty--error">
            <h3>לא הצלחנו לטעון את החנות</h3>
            <p>{loadError}</p>
            <button type="button" className="store-add" onClick={fetchAds}>
              נסו שוב
            </button>
          </div>
        ) : visibleAds.length === 0 ? (
          <div className="store-empty">
            <h3>המדפים מתמלאים</h3>
            <p>
              בקרוב תוכלו לקנות כאן מוצרים לחיות המחמד — עם משלוח עד הבית.
            </p>
            <Link to="/">חזרה לדף הבית</Link>
          </div>
        ) : (
          <>
            <nav
              className="store-animal-nav"
              id="store-animals"
              aria-label="קטגוריות חיות בחנות"
            >
              {animalSections.map((section) => (
                <a
                  key={section.slug}
                  className="store-animal-chip"
                  href={`#store-animal-${section.slug}`}
                >
                  <span
                    className="store-animal-chip-photo"
                    style={{ backgroundImage: `url(${section.image})` }}
                    aria-hidden="true"
                  />
                  <span className="store-animal-chip-text">
                    <strong>{section.name}</strong>
                    <em>{section.products.length} מוצרים</em>
                  </span>
                </a>
              ))}
            </nav>

            <div className="store-animal-sections">
              {animalSections.map((section) => (
                <section
                  key={section.slug}
                  className="store-animal-section"
                  id={`store-animal-${section.slug}`}
                  aria-labelledby={`store-animal-title-${section.slug}`}
                >
                  <header
                    className="store-animal-banner"
                    style={{ backgroundImage: `url(${section.image})` }}
                  >
                    <div className="store-animal-banner-veil" aria-hidden="true" />
                    <div className="store-animal-banner-copy">
                      <p className="store-animal-banner-kicker">מדף ל</p>
                      <h3 id={`store-animal-title-${section.slug}`}>
                        {section.name}
                      </h3>
                      {section.subtitle ? <p>{section.subtitle}</p> : null}
                    </div>
                  </header>
                  <div className="store-grid">
                    {section.products.map((ad, index) =>
                      renderProductCard(ad, index)
                    )}
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default OurProducts;
