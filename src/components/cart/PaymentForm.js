import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faCreditCard,
  faTruck,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import { db } from "@/firebase";
import { clearCart } from "@/redux/cartSlice";
import { updateUserCart } from "@/helpers/firebase-helpers";
import { ensureCheckoutUser } from "@/helpers/checkout-auth";
import { clearGuestCart } from "@/helpers/guest-cart";
import {
  loadLastStoreOrder,
  saveLastStoreOrder,
} from "@/helpers/last-store-order";
import { normalizeCityQuery } from "@/helpers/city-search";
import {
  buildStoreOrderPayload,
  cancelMatchingAwaitingPaymentOrders,
  cancelStoreOrder,
  createStoreOrder,
  ORDER_PAYMENT_METHODS,
} from "@/helpers/store-orders";
import {
  notifyStoreOrderEmails,
  startOnlineStorePayment,
} from "@/helpers/store-payment-client";
import { createStoreOrderNotification } from "@/helpers/admin-notifications";
import { PET_LOCATIONS } from "@/data/pets";
import CitySelect from "@/components/pets/CitySelect";
import "./PaymentForm.css";

const resolveCity = (value = "") => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (PET_LOCATIONS.includes(raw)) return raw;
  const needle = normalizeCityQuery(raw);
  return (
    PET_LOCATIONS.find((city) => normalizeCityQuery(city) === needle) || ""
  );
};

const PaymentForm = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { items, totalQuantity, totalPrice } = useSelector((state) => state.cart);
  const [submitting, setSubmitting] = useState(false);
  // Stays true after a successful place-order so we never flash the empty-cart
  // screen between clearCart() and thank-you unmount.
  const [orderHandedOff, setOrderHandedOff] = useState(false);
  const [error, setError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(
    ORDER_PAYMENT_METHODS.COD
  );

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: currentUser?.email || "",
    phone: "",
    city: "",
    address: "",
    apartment: "",
    notes: "",
  });

  useEffect(() => {
    if (currentUser?.email && !formData.email) {
      setFormData((prev) => ({ ...prev, email: currentUser.email }));
    }
  }, [currentUser?.email, formData.email]);

  useEffect(() => {
    if (searchParams.get("cancelled") === "1") {
      setError("התשלום בוטל. אפשר לנסות שוב או לבחור תשלום במסירה.");
    }
  }, [searchParams]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!items.length) {
      setError("העגלה ריקה.");
      return;
    }

    if (!formData.address.trim()) {
      setError("נא למלא כתובת למשלוח.");
      return;
    }

    const resolvedCity = resolveCity(formData.city);
    if (!resolvedCity) {
      setError("נא לבחור עיר מהרשימה (אפשר לחפש לפי שם).");
      return;
    }

    if (!String(formData.email || "").includes("@")) {
      setError("נא למלא אימייל לקבלת אישור ההזמנה.");
      return;
    }

    setSubmitting(true);
    setError("");
    let createdOrderId = null;
    let handedOff = false;
    try {
      // Guests: silent anonymous Firebase session (no registration form).
      const checkoutUser = await ensureCheckoutUser().catch(() => null);
      const buyerUid = checkoutUser?.uid || currentUser?.uid || null;
      const contactDetails = { ...formData, city: resolvedCity };

      const payload = buildStoreOrderPayload({
        userId: buyerUid,
        contactDetails,
        items,
        paymentMethod,
        notes: formData.notes,
      });
      const orderId = await createStoreOrder(db, payload);
      createdOrderId = orderId;

      if (paymentMethod === ORDER_PAYMENT_METHODS.ONLINE) {
        try {
          const payment = await startOnlineStorePayment(orderId);
          if (payment.alreadyPaid && payment.redirectUrl) {
            setOrderHandedOff(true);
            handedOff = true;
            if (buyerUid) {
              await updateUserCart(buyerUid, []).catch(() => null);
            }
            clearGuestCart();
            dispatch(clearCart());
            window.location.assign(payment.redirectUrl);
            return;
          }
          if (!payment.url) {
            throw new Error("לא התקבלה כתובת תשלום");
          }
          // Keep cart until payment completes — webhook/thank-you clear it.
          setOrderHandedOff(true);
          handedOff = true;
          window.location.assign(payment.url);
          return;
        } catch (paymentError) {
          // Don't leave a ghost "awaiting payment" order next to a later COD order.
          await cancelStoreOrder(db, orderId, "online_payment_failed").catch(
            () => null
          );
          createdOrderId = null;
          throw paymentError;
        }
      }

      // Lock UI on the waiting screen BEFORE clearing the cart / navigating.
      setOrderHandedOff(true);
      handedOff = true;

      const thankYouState = {
        orderId,
        totalPrice: payload.totalPrice,
        totalQuantity: payload.totalQuantity,
        city: resolvedCity,
        paymentMethod,
        email: formData.email,
        items: payload.items,
        contactDetails: payload.contactDetails,
      };
      saveLastStoreOrder(thankYouState);
      navigate("/order/thank-you", {
        state: thankYouState,
        replace: true,
      });

      // COD: clear any earlier failed online attempt for the same cart.
      if (buyerUid) {
        void cancelMatchingAwaitingPaymentOrders(db, {
          userId: buyerUid,
          totalPrice: payload.totalPrice,
          totalQuantity: payload.totalQuantity,
          exceptOrderId: orderId,
        }).catch(() => null);
        void updateUserCart(buyerUid, []).catch(() => null);
      }

      clearGuestCart();
      dispatch(clearCart());
      // Thank-you page also sends backup emails; keepalive covers navigation.
      void Promise.allSettled([
        createStoreOrderNotification({ orderId, order: payload }),
        notifyStoreOrderEmails(orderId, payload),
      ]);
    } catch (err) {
      console.error("Error creating store order/payment:", err);
      if (createdOrderId) {
        await cancelStoreOrder(db, createdOrderId, "checkout_failed").catch(
          () => null
        );
      }
      if (err.code === "grow_not_configured") {
        setPaymentMethod(ORDER_PAYMENT_METHODS.COD);
        setError(
          "תשלום באתר לא זמין כרגע. בחרו תשלום במסירה והשליחו יגבה במקום."
        );
      } else {
        const raw = String(err.message || "");
        // Never surface infra/provider setup text to buyers.
        if (
          /netlify|grow|meshulam|api key|configured|smtp|firebase|service account|forbidden|unauthorized|internal/i.test(
            raw
          )
        ) {
          setError("לא הצלחנו לפתוח תשלום באתר. נסו תשלום במסירה, או נסו שוב בעוד רגע.");
        } else {
          setError(raw || "לא הצלחנו להשלים את ההזמנה. נסו שוב.");
        }
      }
    } finally {
      // Never unlock the waiting screen after a successful handoff — that was
      // flashing "אין פריטים לתשלום" before thank-you mounted.
      if (!handedOff) setSubmitting(false);
    }
  };

  if (submitting || orderHandedOff) {
    return (
      <div className="checkout-page checkout-processing" dir="rtl">
        <div className="checkout-processing-card" role="status" aria-live="polite">
          <picture>
            <source srcSet="/petzo-logo-mark.webp" type="image/webp" />
            <img
              className="checkout-processing-logo"
              src="/petzo-logo.jpg"
              alt="Petzo"
              width={88}
              height={88}
            />
          </picture>
          <p className="checkout-processing-brand">Petzo</p>
          <h1>ממתינים לאישור ההזמנה…</h1>
          <p>שומרים את הרכישה שלכם. עוד רגע תעברו למסך האישור.</p>
        </div>
      </div>
    );
  }

  if (!items.length) {
    const lastOrder = loadLastStoreOrder();
    if (lastOrder?.orderId) {
      return (
        <Navigate
          to={`/order/thank-you?orderId=${encodeURIComponent(lastOrder.orderId)}`}
          replace
          state={lastOrder}
        />
      );
    }
    return (
      <div className="checkout-page" dir="rtl">
        <div className="checkout-empty">
          <h1>העגלה ריקה</h1>
          <p>הוסיפו מוצר מהחנות כדי להמשיך לתשלום.</p>
          <Link to="/our-products">חזרה לחנות</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page" dir="rtl">
      <div className="checkout-header">
        <div>
          <p className="checkout-kicker">מתחילים את החוויה</p>
          <h1>
            <FontAwesomeIcon icon={faTruck} />
            משלוח עד הבית
          </h1>
          <p className="checkout-experience-note">
            ממלאים כתובת, משלמים — ואנחנו מלווים אתכם עד שהחבילה מגיעה לדלת.
          </p>
        </div>
        <Link to="/cart" className="checkout-back">
          <FontAwesomeIcon icon={faArrowRight} />
          חזרה לעגלה
        </Link>
      </div>

      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit}>
          <div className="checkout-row">
            <label>
              שם פרטי
              <input
                name="firstName"
                value={formData.firstName}
                onChange={handleChange}
                required
                autoComplete="given-name"
              />
            </label>
            <label>
              שם משפחה
              <input
                name="lastName"
                value={formData.lastName}
                onChange={handleChange}
                required
                autoComplete="family-name"
              />
            </label>
          </div>

          <div className="checkout-row">
            <label>
              אימייל
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </label>
            <label>
              טלפון
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                required
                autoComplete="tel"
              />
            </label>
          </div>

          <CitySelect
            id="checkout-city"
            name="city"
            label="עיר / יישוב"
            value={formData.city}
            onChange={handleChange}
            required
            emptyLabel="הקלידו לחיפוש עיר או יישוב…"
            searchable
          />

          <label>
            רחוב ומספר בית
            <input
              name="address"
              value={formData.address}
              onChange={handleChange}
              required
              autoComplete="street-address"
              placeholder="לדוגמה: הרצל 15"
            />
          </label>

          <label>
            דירה / קומה (אופציונלי)
            <input
              name="apartment"
              value={formData.apartment}
              onChange={handleChange}
              placeholder="דירה 4"
            />
          </label>

          <label>
            הערות לשליח (אופציונלי)
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              rows={3}
              placeholder="קוד לבניין, שעות נוחות וכו׳"
            />
          </label>

          <fieldset className="checkout-payment-methods">
            <legend>אמצעי תשלום</legend>
            <label className="checkout-pay-option">
              <input
                type="radio"
                name="paymentMethod"
                value={ORDER_PAYMENT_METHODS.ONLINE}
                checked={paymentMethod === ORDER_PAYMENT_METHODS.ONLINE}
                onChange={() => setPaymentMethod(ORDER_PAYMENT_METHODS.ONLINE)}
              />
              <span>
                <strong>
                  <FontAwesomeIcon icon={faCreditCard} /> תשלום באתר
                </strong>
                <small>כרטיס אשראי או ביט — מאובטח</small>
              </span>
            </label>
            <label className="checkout-pay-option">
              <input
                type="radio"
                name="paymentMethod"
                value={ORDER_PAYMENT_METHODS.COD}
                checked={paymentMethod === ORDER_PAYMENT_METHODS.COD}
                onChange={() => setPaymentMethod(ORDER_PAYMENT_METHODS.COD)}
              />
              <span>
                <strong>
                  <FontAwesomeIcon icon={faTruck} /> תשלום במסירה
                </strong>
                <small>מזומן או ביט כשהשליח מגיע</small>
              </span>
            </label>
          </fieldset>

          {error && <p className="checkout-error">{error}</p>}

          <button type="submit" className="checkout-submit" disabled={submitting}>
            {submitting
              ? "מעבד..."
              : paymentMethod === ORDER_PAYMENT_METHODS.ONLINE
                ? "המשך לתשלום מאובטח"
                : "אישור הזמנה ומשלוח"}
          </button>
        </form>

        <aside className="checkout-summary">
          <h2>המוצרים בהזמנה</h2>
          <ul className="checkout-summary-products">
            {items.map((item) => (
              <li key={item.id}>
                <img
                  src={item.photos?.[0] || require("@/assets/no-image.jpg")}
                  alt=""
                />
                <div>
                  <span className="checkout-summary-title">{item.title}</span>
                  <span className="checkout-summary-qty">× {item.quantity}</span>
                </div>
                <strong>
                  ₪{(item.price * item.quantity).toLocaleString("he-IL")}
                </strong>
              </li>
            ))}
          </ul>
          <p className="checkout-total">
            <span>{totalQuantity} מוצרים</span>
            <strong>₪{Number(totalPrice).toLocaleString("he-IL")}</strong>
          </p>
        </aside>
      </div>
    </div>
  );
};

export default PaymentForm;
