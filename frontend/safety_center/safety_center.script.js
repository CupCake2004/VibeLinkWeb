import {
    auth,
    db
} from "../login/firebase-config.js";

import {
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

export function initSafetyCenter() {
    const page = document.querySelector("[data-safety-center]");

    if (!page || page.dataset.ready === "true") {
        return;
    }

    page.dataset.ready = "true";

    page.addEventListener("click", handleSafetyPageClick);

    syncSafetyCenterVisit();
}

function handleSafetyPageClick(event) {
    const navigationButton = event.target.closest(
        "[data-settings-target]"
    );

    if (navigationButton) {
        navigateToSettingsPage(
            navigationButton.dataset.settingsTarget
        );

        return;
    }

    const expandButton = event.target.closest(
        "[data-safety-expand]"
    );

    if (expandButton) {
        toggleExpandableGuide(expandButton);
        return;
    }

    const faqButton = event.target.closest(
        "[data-safety-faq]"
    );

    if (faqButton) {
        toggleFaqItem(faqButton);
    }
}

function navigateToSettingsPage(target) {
    if (!target) {
        return;
    }

    if (typeof window.switchTab === "function") {
        window.switchTab(null, target);
    }
}

function toggleExpandableGuide(button) {
    const panelId = button.getAttribute("aria-controls");
    const panel = document.getElementById(panelId);

    if (!panel) {
        return;
    }

    const isExpanded =
        button.getAttribute("aria-expanded") === "true";

    const nextExpandedState = !isExpanded;

    button.setAttribute(
        "aria-expanded",
        String(nextExpandedState)
    );

    panel.hidden = !nextExpandedState;

    const expandLabel = button.querySelector(
        "[data-expand-label]"
    );

    const collapseLabel = button.querySelector(
        "[data-collapse-label]"
    );

    if (expandLabel) {
        expandLabel.hidden = nextExpandedState;
    }

    if (collapseLabel) {
        collapseLabel.hidden = !nextExpandedState;
    }

    button
        .closest(".safety-story-card")
        ?.classList.toggle(
            "is-expanded",
            nextExpandedState
        );
}

function toggleFaqItem(button) {
    const panelId = button.getAttribute("aria-controls");
    const panel = document.getElementById(panelId);
    const faqList = button.closest(".safety-faq-list");

    if (!panel || !faqList) {
        return;
    }

    const isExpanded =
        button.getAttribute("aria-expanded") === "true";

    closeOtherFaqItems(faqList, button);

    const nextExpandedState = !isExpanded;

    button.setAttribute(
        "aria-expanded",
        String(nextExpandedState)
    );

    panel.hidden = !nextExpandedState;

    button
        .closest(".safety-faq-item")
        ?.classList.toggle(
            "is-expanded",
            nextExpandedState
        );
}

function closeOtherFaqItems(faqList, activeButton) {
    faqList
        .querySelectorAll("[data-safety-faq]")
        .forEach((button) => {
            if (button === activeButton) {
                return;
            }

            const panelId = button.getAttribute(
                "aria-controls"
            );

            const panel = document.getElementById(panelId);

            button.setAttribute(
                "aria-expanded",
                "false"
            );

            if (panel) {
                panel.hidden = true;
            }

            button
                .closest(".safety-faq-item")
                ?.classList.remove("is-expanded");
        });
}

async function syncSafetyCenterVisit() {
    const user = auth.currentUser;

    if (!user) {
        return;
    }

    try {
        await setDoc(
            doc(db, "user_settings", user.uid),
            {
                safety_center: {
                    lastVisitedAt: serverTimestamp()
                }
            },
            {
                merge: true
            }
        );
    } catch (error) {
        console.error(
            "[SafetyCenter] Visit synchronization failed.",
            error
        );
    }
}

window.initSafetyCenter = initSafetyCenter;