import * as Sentry from "@sentry/react";
import { isPetMarketplaceCategory } from "@/data/pets";
import { isListingExpired } from "@/helpers/listing-expiry";

export const FormatDateTimestampToDate = (timestamp) => {
    if (!timestamp) return '';

    if (timestamp.seconds) {
        return new Date(timestamp.seconds * 1000).toLocaleDateString('he-IL');
    }

    if (typeof timestamp.toDate === "function") {
        return timestamp.toDate().toLocaleDateString('he-IL');
    }

    const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('he-IL');
};

/** True when listing expiry is in the past. Missing/invalid dates stay visible. */
export const IsDateNowGreaterThanAdDate = (adAvailableUntil) => {
    try {
        return isListingExpired(adAvailableUntil);
    } catch (error) {
        console.error(error);
        Sentry.captureException(`Error IsDateNowGreaterThanAdDate`, {
            tags: {
                component: "Functions",
            },
            extra: {
                info: error,
            },
        });
        // Fail open — never hide inventory because of a date parse glitch.
        return false;
    }
};;

export const DeletedAttributesAfterUpdateForm = (data) => {
    let newData = data;
    switch (data.category) {
        case 'סוסים':
            delete newData.title;
            delete newData.seed_type;
            delete newData.semen_type;
            delete newData.accessory;
            break;

        case 'זרע':
            delete newData.title;
            delete newData.age;
            delete newData.gender;
            delete newData.accessory;
            delete newData.breed;
            break;

        case 'אביזרים':
            delete newData.title;
            delete newData.age;
            delete newData.gender;
            delete newData.breed;
            delete newData.seed_type;
            delete newData.semen_type;
            delete newData.hasCertificate;
            break;

        case 'חנות':
            // Store products keep title + price + store_animals; strip marketplace-only fields.
            delete newData.age;
            delete newData.ageYears;
            delete newData.ageMonths;
            delete newData.ageInMonths;
            delete newData.gender;
            delete newData.breed;
            delete newData.seed_type;
            delete newData.semen_type;
            delete newData.hasCertificate;
            delete newData.forAdoption;
            delete newData.seed_animal;
            delete newData.service_animals;
            delete newData.contact;
            delete newData.phoneNumber;
            delete newData.location;
            delete newData.district;
            if (!Array.isArray(newData.store_animals) || !newData.store_animals.length) {
                delete newData.store_animals;
            }
            break;

        default:
            if (isPetMarketplaceCategory(data.category)) {
                delete newData.seed_type;
                delete newData.semen_type;
                delete newData.accessory;
                break;
            }

            delete newData.age;
            delete newData.gender;
            delete newData.breed;
            delete newData.seed_type;
            delete newData.semen_type;
            delete newData.accessory;
            delete newData.price;
            delete newData.hasCertificate;
            break;
    }

    return newData;
}

export function isPhoneNumberIsraeliValid(phoneNumber) {
    const israeliPhoneRegex = /^(?:(?:(\+?972|\(\+?972\)|\+?\(972\))(?:\s|\.|-)?([1-9]\d?))|(0[23489]{1})|(0[57]{1}[0-9]))(?:\s|\.|-)?([^0\D]{1}\d{2}(?:\s|\.|-)?\d{4})$/;
    return israeliPhoneRegex.test(phoneNumber);
}