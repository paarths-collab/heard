import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useInputMethod } from "../../layout/useInputMethod";
import { VoiceCommand } from "../../voice/VoiceCommand";
import styles from "./navBar.module.css";

const primary = [
  { to: "/", label: "Home", end: true },
  { to: "/keyboard", label: "Keyboard" },
  { to: "/phrases", label: "Phrases" },
  { to: "/settings", label: "Settings" },
];
const more = [
  { to: "/caregiver", label: "Caregiver" },
  { to: "/ai", label: "AI Dashboard" },
  { to: "/gaze-lab", label: "Gaze Lab" },
  { to: "/hardware-lab", label: "Hardware Lab" },
];

/**
 * Page navigation for mouse, touch and keyboard (and system pointers such as
 * Head Pointer). Eye, head and switch modes hide it: their screens stay at four
 * large targets, and the board's own Home and Back tiles move between pages.
 */
export function NavBar() {
  const method = useInputMethod();
  const { pathname } = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);
  // Close the More menu after navigating.
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);
  if (method !== "pointer") return null;
  const inMore = more.some((item) => pathname.startsWith(item.to));
  return (
    <nav className={styles.bar} aria-label="Pages" data-app-nav="">
      <NavLink to="/" className={styles.brand} aria-label="Heard home">
        <span className={styles.mark} aria-hidden="true">“</span>
        Heard
      </NavLink>
      <ul className={styles.links}>
        {primary.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={styles.link}>
              {item.label}
            </NavLink>
          </li>
        ))}
        <li>
          <details ref={menu} className={styles.more}>
            <summary className={styles.link} data-active={inMore} aria-label="More pages">
              More
            </summary>
            <ul className={styles.menu}>
              {more.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className={styles.menuLink}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </details>
        </li>
      </ul>
      <VoiceCommand />
    </nav>
  );
}
