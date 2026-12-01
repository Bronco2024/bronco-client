import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBoxOpen,
  faCheckCircle,
  faCreditCard,
  faEnvelopeOpenText,
  faHouseChimney,
  faTruck,
  faTruckFast,
} from "@fortawesome/free-solid-svg-icons";
import { useDispatch } from "react-redux";
import { useAuth } from "@/context/AuthProvider";
import { clearCart } from "@/redux/cartSlice";
import { clearGuestCart } from "@/helpers/guest-cart";
import { updateUserCart } from "@/helpers/firebase-helpers";
import {
  ORDER_PAYMENT_LABELS,
  ORDER_PAYMENT_METHODS,
} from "@/helpers/store-orders";
import {
  fetchStorePaymentStatus,
  notifyStoreOrderEmails,
} from "@/helpers/store-payment-client";
import { createStoreOrderNotification } from "@/helpers/admin-notifications";
import { claimOrderNotify } from "@/helpers/order-notify-once";
import { PURCHASE_JOURNEY_STEPS } from "@/helpers/purchase-status";
import {
  loadLastStoreOrder,
  saveLastStoreOrder,
} from "@/helpers/last-store-order";
import "./ThankYou.css";

const ThankYou = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const { currentUser } = useAuth();

  const orderFromState = useMemo(() => {
    const fromNav = location.state || {};
    if (fromNav.orderId) return fromNav;
    return loadLastStoreOrder() || {};
  }, [location.state]);

  const orderId = searchParams.get("orderId") || orderFromState.orderId || "";
  const paidQuery = searchParams.get("paid") === "1";
  const isCodOrder =
    orderFromState.paymentMethod === ORDER_PAYMENT_METHODS.COD;

  const [paymentStatus, setPaymentStatus] = useState(
    paidQuery ? "paid" : isCodOrder ? "cod" : ""
  );
  const [totalPrice, setTotalPrice] = useState(orderFromState.totalPrice);
  const [phase, setPhase] = useState("waiting"); // waiting | ready

  useEffect(() => {
    if (!orderId) return;
    saveLastStoreOrder({
      ...orderFromState,
      orderId,
      totalPrice: totalPrice ?? orderFromState.totalPrice,
      paymentMethod:
        orderFromState.paymentMethod ||
        (paidQuery
          ? ORDER_PAYMENT_METHODS.ONLINE
          : isCodOrder
            ? ORDER_PAYMENT_METHODS.COD
            : orderFromState.paymentMethod),
    });
  }, [orderId, orderFromState, totalPrice, paidQuery, isCodOrder]);

  useEffect(() => {
    let cancelled = false;
    let readyTimer = null;

    const finishPaid = async () => {
      clearGuestCart();
      if (currentUser?.uid) {
        try {
          await updateUserCart(currentUser.uid, []);
        } catch (_error) {
          // non-blocking
        }
      }
      dispatch(clearCart());
    };

    const markReadySoon = (delayMs = 700) => {
      if (readyTimer) clearTimeout(readyTimer);
      readyTimer = setTimeout(() => {
        if (!cancelled) setPhase("ready");
      }, delayMs);
    };

    const buildOrderSnapshot = (overrides = {}) => ({
      totalPrice:
        overrides.totalPrice != null
          ? overrides.totalPrice
          : orderFromState.totalPrice,
      totalQuantity: orderFromState.totalQuantity,
      paymentMethod:
        overrides.paymentMethod ||
        orderFromState.paymentMethod ||
        (isCodOrder
          ? ORDER_PAYMENT_METHODS.COD
          : ORDER_PAYMENT_METHODS.ONLINE),
      paymentStatus: overrides.paymentStatus || "",
      contactDetails: orderFromState.contactDetails || {
        city: orderFromState.city || "",
      },
      email: orderFromState.email || currentUser?.email || "",
      items: orderFromState.items || [],
    });

    const notifyOnceInBackground = (snapshot) => {
      if (!orderId || !claimOrderNotify(orderId)) return;
      // Never block the confirmation UI on SMTP / FormSubmit.
      void Promise.allSettled([
        notifyStoreOrderEmails(orderId, snapshot),
        createStoreOrderNotification({ orderId, order: snapshot }),
      ]);
    };

    const run = async () => {
      // Show confirmation quickly — do not wait on email providers.
      markReadySoon(orderId ? 800 : 500);

      if (!orderId) return;

      try {
        if (
          paidQuery ||
          orderFromState.paymentMethod === ORDER_PAYMENT_METHODS.ONLINE
        ) {
          try {
            const status = await fetchStorePaymentStatus(orderId);
            if (cancelled) return;
            setPaymentStatus(
              status.paymentStatus || (paidQuery ? "paid" : "pending")
            );
            if (status.totalPrice != null) setTotalPrice(status.totalPrice);
            if (status.paymentStatus === "paid" || paidQuery) {
              await finishPaid();
              notifyOnceInBackground(
                buildOrderSnapshot({
                  totalPrice:
                    status.totalPrice != null
                      ? status.totalPrice
                      : totalPrice,
                  paymentMethod: ORDER_PAYMENT_METHODS.ONLINE,
                  paymentStatus: "paid",
                })
              );
            }
          } catch (_error) {
            if (!cancelled && paidQuery) {
              setPaymentStatus("paid");
              await finishPaid();
              notifyOnceInBackground(
                buildOrderSnapshot({
                  paymentMethod: ORDER_PAYMENT_METHODS.ONLINE,
                  paymentStatus: "paid",
                })
              );
            }
          }
        } else if (isCodOrder) {
          await finishPaid();
          notifyOnceInBackground(
            buildOrderSnapshot({
              paymentMethod: ORDER_PAYMENT_METHODS.COD,
              paymentStatus: "cod",
            })
          );
        }
      } catch (_error) {
        // Still reveal the confirmation screen — order already exists.
      } finally {
        if (!cancelled) markReadySoon(orderId ? 200 : 0);
      }
    };

    run();
    return () => {
      cancelled = true;
      if (readyTimer) clearTimeout(readyTimer);
    };
  }, [
    orderId,
    paidQuery,
    currentUser?.uid,
    currentUser?.email,
    dispatch,
    orderFromState.paymentMethod,
    orderFromState.totalQuantity,
    orderFromState.contactDetails,
    orderFromState.city,
    orderFromState.email,
    orderFromState.items,
    orderFromState.totalPrice,
    isCodOrder,
  ]);

  const isPaid = paymentStatus === "paid" || paidQuery;
  const isCod =
    paymentStatus === "cod" ||
    orderFromState.paymentMethod === ORDER_PAYMENT_METHODS.COD;
  const paymentLabel = isPaid
    ? ORDER_PAYMENT_LABELS[ORDER_PAYMENT_METHODS.ONLINE]
    : isCod
      ? ORDER_PAYMENT_LABELS[ORDER_PAYMENT_METHODS.COD]
      : ORDER_PAYMENT_LABELS[orderFromState.paymentMethod] || "תשלום";
  const emailHint =
    orderFromState.email || currentUser?.email || "";
  const city = orderFromState.city || orderFromState.contactDetails?.city || "";
  const itemCount = Number(orderFromState.totalQuantity || 0);

  if (phase === "waiting") {
    return (
      <div className="thank-you-container thank-you-waiting" dir="rtl">
        <div className="thank-you-content thank-you-waiting-card" role="status" aria-live="polite">
          <picture>
            <source srcSet="/petzo-logo-mark.webp" type="image/webp" />
            <img
              className="thank-you-logo"
              src="/petzo-logo.jpg"
              alt="Petzo"
              width={88}
              height={88}
            />
          </picture>
          <div className="thank-you-pulse" aria-hidden="true" />
          <p className="thank-you-brand">Petzo</p>
          <h1>ממתינים לאישור ההזמנה…</h1>
          <p>
            הרכישה שלכם בעיבוד עכשיו. עוד רגע תראו את פרטי ההזמנה כאן,
            ואישור יישלח גם למייל.
          </p>
          {orderId ? (
            <p className="thank-you-meta">מספר הזמנה: {orderId}</p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="thank-you-container" dir="rtl">
      <div className="thank-you-content">
        <picture>
          <source srcSet="/petzo-logo-mark.webp" type="image/webp" />
          <img
            className="thank-you-logo thank-you-logo-sm"
            src="/petzo-logo.jpg"
            alt="Petzo"
            width={64}
            height={64}
          />
        </picture>
        <FontAwesomeIcon icon={faCheckCircle} className="thank-you-icon" />
        <h1>
          {isPaid
            ? "ההזמנה אושרה!"
            : isCod
              ? "קיבלנו את ההזמנה"
              : orderId
                ? "ההזמנה התקבלה"
                : "תודה שקניתם ב־Petzo"}
        </h1>
        <p>
          {isPaid
            ? "תודה. אנחנו אורזים — ותוכלו לעקוב עד שהמשלוח מגיע הביתה."
            : isCod
              ? "תודה. נאשר, נארוז, ונעדכן אתכם בכל שלב עד הדלת."
              : orderId
                ? "אם סיימתם לשלם, הסטטוס יתעדכן תוך רגעים."
                : "אם ביצעתם הזמנה ממש עכשיו — בדקו את תיבת המייל לאישור."}
        </p>

        {emailHint ? (
          <p className="thank-you-email-note">
            <FontAwesomeIcon icon={faEnvelopeOpenText} />
            {" "}אישור ההזמנה בדרך אל {emailHint}
          </p>
        ) : null}

        {(isPaid || isCod || orderId) && (
          <p className="thank-you-meta">
            <FontAwesomeIcon icon={isPaid ? faCreditCard : faTruck} />
            {isPaid ? " שולם באתר" : " משלוח עד הבית"}
            {city ? ` · ${city}` : ""}
            {" · "}
            {paymentLabel}
            {itemCount > 0 ? ` · ${itemCount} פריטים` : ""}
          </p>
        )}
        {totalPrice != null && (
          <p className="thank-you-total">
            סה״כ: ₪{Number(totalPrice).toLocaleString("he-IL")}
          </p>
        )}
        {orderId && (
          <p className="thank-you-meta">מספר הזמנה: {orderId}</p>
        )}

        <ol className="thank-you-journey" aria-label="מההזמנה עד הבית">
          {PURCHASE_JOURNEY_STEPS.map((step, index) => (
            <li key={step.id} className={index === 0 ? "is-active" : ""}>
              <span>
                <FontAwesomeIcon
                  icon={
                    index === 0
                      ? faBoxOpen
                      : index === 1
                        ? faTruck
                        : index === 2
                          ? faTruckFast
                          : faHouseChimney
                  }
                />
              </span>
              {step.shortLabel}
            </li>
          ))}
        </ol>
        <p className="thank-you-journey-note">
          אפשר לעקוב אחרי ההזמנה בכל רגע — עד שהמשלוח מגיע הביתה.
        </p>

        <div className="button-container">
          {currentUser && !currentUser.isAnonymous ? (
            <button type="button" onClick={() => navigate("/my-purchases")}>
              מעקב הזמנות שלי
            </button>
          ) : (
            <p className="thank-you-journey-note">
              שמרו את מספר ההזמנה ואת המייל — נעדכן אתכם משם.
            </p>
          )}
          <Link to="/our-products" className="thank-you-secondary">
            חזרה לחנות
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ThankYou;
