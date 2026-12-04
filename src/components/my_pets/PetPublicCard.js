import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPublicPetCard } from "@/helpers/my-pets";
import { calcAgeFromBirthDate, formatDateHe } from "@/helpers/my-pets-age";
import { getSpeciesLabel } from "@/data/my-pets";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import "./MyPets.css";

const PetPublicCard = () => {
  const { shareId } = useParams();
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);

  useSeo({
    title: `כרטיס חירום | ${SITE_NAME}`,
    description: "כרטיס חירום לחיית מחמד ב־Petzo",
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const row = await getPublicPetCard(shareId);
        if (!cancelled) setCard(row);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  if (loading) {
    return (
      <div className="mypets-public" dir="rtl">
        <div className="mypets-public-card">
          <div className="mypets-public-body">
            <p>טוען כרטיס…</p>
          </div>
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="mypets-public" dir="rtl">
        <div className="mypets-public-card">
          <div className="mypets-public-body">
            <h1>הכרטיס לא זמין</h1>
            <p>ייתכן שהשיתוף כובה על ידי בעל החיה.</p>
          </div>
        </div>
      </div>
    );
  }

  const age = calcAgeFromBirthDate(card.birthDate);

  return (
    <div className="mypets-public" dir="rtl">
      <article className="mypets-public-card">
        <img src={card.photoUrl || "/petzo-logo.jpg"} alt={card.name || ""} />
        <div className="mypets-public-body">
          <p className="mypets-kicker">Petzo Emergency Card</p>
          <h1>{card.name}</h1>
          <p className="mypets-card-meta">
            {getSpeciesLabel(card.species)}
            {card.breed ? ` · ${card.breed}` : ""}
            {age?.label ? ` · ${age.label}` : ""}
          </p>
          <dl>
            {card.microchipId ? (
              <>
                <dt>שבב</dt>
                <dd>{card.microchipId}</dd>
              </>
            ) : null}
            {card.ownerName ? (
              <>
                <dt>בעלים</dt>
                <dd>{card.ownerName}</dd>
              </>
            ) : null}
            {card.ownerPhone ? (
              <>
                <dt>טלפון</dt>
                <dd>
                  <a href={`tel:${card.ownerPhone}`}>{card.ownerPhone}</a>
                </dd>
              </>
            ) : null}
            {card.allergies ? (
              <>
                <dt>אלרגיות</dt>
                <dd>{card.allergies}</dd>
              </>
            ) : null}
            {card.healthNotes ? (
              <>
                <dt>מידע רפואי חשוב</dt>
                <dd>{card.healthNotes}</dd>
              </>
            ) : null}
            {card.birthDate ? (
              <>
                <dt>תאריך לידה</dt>
                <dd>{formatDateHe(card.birthDate)}</dd>
              </>
            ) : null}
          </dl>
        </div>
      </article>
    </div>
  );
};

export default PetPublicCard;
