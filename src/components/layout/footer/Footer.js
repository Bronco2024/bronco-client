import './Footer.css';
import { Link } from 'react-router-dom';
import { SITE_SERVICES, MARKETPLACE_CATEGORIES } from '@/data/pets';
import {
    SITE_NAME,
    CONTACT_EMAIL,
    CONTACT_PHONE_DISPLAY,
    CONTACT_WHATSAPP_URL,
} from '@/data/site-config';

const Footer = () => {
    return (
        <footer className="footer-container">
            <div className="footer-content">
                <div className="footer-brand">
                    <div className="footer-logo">
                        <picture>
                            <source srcSet="/petzo-logo-mark.webp" type="image/webp" />
                            <img
                                className="footer-brand-logo"
                                src="/petzo-logo.jpg"
                                alt={SITE_NAME}
                                width={140}
                                height={130}
                                loading="lazy"
                                decoding="async"
                            />
                        </picture>
                        <div>
                            <p>המקום שמחבר בין חיות מחמד, אנשים ושירותים במקום אחד.</p>
                        </div>
                    </div>
                </div>

                <div className="footer-section">
                    <h2>קטגוריות</h2>
                    <div className="footer-links">
                        {MARKETPLACE_CATEGORIES.map((category) => (
                            <Link key={category.slug} to={category.path} className="about-link">
                                {category.name}
                            </Link>
                        ))}
                        <Link to="/listings" className="about-link">כל המודעות</Link>
                    </div>
                </div>

                <div className="footer-section">
                    <h2>שירותים</h2>
                    <div className="footer-links">
                        <Link to="/services" className="about-link">כל השירותים</Link>
                        {SITE_SERVICES.slice(0, 5).map((service) => (
                            <Link key={service.path} to={service.path} className="about-link">
                                {service.name}
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="footer-section">
                    <h2>האתר</h2>
                    <div className="footer-links">
                        <Link to="/about-us" className="about-link">אודותינו</Link>
                        <Link to="/adoption" className="about-link">אימוץ</Link>
                        <Link to="/lost-found" className="about-link">אבידות ומציאות</Link>
                        <Link to="/regulations" className="about-link">תקנון</Link>
                        <Link to="/privacy-policy" className="about-link">מדיניות פרטיות</Link>
                    </div>
                </div>

                <div className="footer-section">
                    <h2>צור קשר</h2>
                    <div className="contact-item">
                        <a className="contact-link" href={`mailto:${CONTACT_EMAIL}`}>
                            {CONTACT_EMAIL}
                        </a>
                        <a
                            href={CONTACT_WHATSAPP_URL}
                            className="contact-link"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${CONTACT_PHONE_DISPLAY}`}
                        >
                            {CONTACT_PHONE_DISPLAY}
                        </a>
                    </div>
                </div>
            </div>

            <div className="footer-bottom">
                <p className="copyright-text">
                    © {new Date().getFullYear()} {SITE_NAME}. כל הזכויות שמורות.
                </p>
            </div>
        </footer>
    );
};

export default Footer;
