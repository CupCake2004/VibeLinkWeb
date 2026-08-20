(function initializeDesktopLayoutLock() {
    "use strict";

    const MINIMUM_DESKTOP_WIDTH = 1366;
    const DESKTOP_SCREEN_THRESHOLD = 1024;
    const STORAGE_KEY = "vibelinkDesktopLayoutWidth";
    const desktopPointer = window.matchMedia(
        "(hover: hover) and (pointer: fine)",
    );

    if (
        !desktopPointer.matches ||
        Number(window.screen?.width || 0) < DESKTOP_SCREEN_THRESHOLD
    ) {
        return;
    }

    const root = document.documentElement;
    const storedWidth = Number(
        window.sessionStorage.getItem(STORAGE_KEY) || 0,
    );
    const availableScreenWidth = Number(
        window.screen?.availWidth || window.screen?.width || 0,
    );
    const currentDesktopWidth =
        window.innerWidth >= DESKTOP_SCREEN_THRESHOLD
            ? window.innerWidth
            : availableScreenWidth;
    const lockedWidth = Math.max(
        MINIMUM_DESKTOP_WIDTH,
        storedWidth,
        currentDesktopWidth,
    );

    root.dataset.desktopLayoutLock = "true";

    let appliedLogicalWidth = 0;

    function synchronizeLockedWidthWithApplicationZoom() {
        const computedZoom = Number.parseFloat(
            window.getComputedStyle(root).getPropertyValue(
                "--app-zoom",
            ),
        );
        const inlineZoom = Number.parseFloat(
            root.style.zoom || "",
        );
        const applicationZoom =
            computedZoom > 0
                ? computedZoom
                : inlineZoom > 0
                    ? inlineZoom
                    : 1;
        const logicalWidth = Math.round(
            lockedWidth / applicationZoom,
        );

        if (logicalWidth === appliedLogicalWidth) {
            return;
        }

        appliedLogicalWidth = logicalWidth;
        root.style.setProperty(
            "--desktop-layout-min-width",
            `${logicalWidth}px`,
        );
    }

    synchronizeLockedWidthWithApplicationZoom();

    try {
        window.sessionStorage.setItem(
            STORAGE_KEY,
            String(Math.round(lockedWidth)),
        );
    } catch {
        // Layout locking remains available when session storage is blocked.
    }

    function disableCompactViewportRules(ruleList) {
        for (const rule of Array.from(ruleList || [])) {
            if (
                rule.type === CSSRule.MEDIA_RULE &&
                /max-width\s*:/i.test(rule.conditionText || "")
            ) {
                rule.media.mediaText = "not all";
                continue;
            }

            if (rule.cssRules) {
                disableCompactViewportRules(rule.cssRules);
            }
        }
    }

    function lockLoadedStylesheets() {
        for (const stylesheet of Array.from(document.styleSheets)) {
            try {
                disableCompactViewportRules(stylesheet.cssRules);
            } catch {
                // Cross-origin stylesheets are intentionally left untouched.
            }
        }
    }

    let scanFrame = 0;

    function scheduleStylesheetScan() {
        window.cancelAnimationFrame(scanFrame);
        scanFrame = window.requestAnimationFrame(
            lockLoadedStylesheets,
        );
    }

    document.addEventListener(
        "DOMContentLoaded",
        lockLoadedStylesheets,
        { once: true },
    );

    window.addEventListener(
        "load",
        lockLoadedStylesheets,
        { once: true },
    );

    document.addEventListener(
        "load",
        scheduleStylesheetScan,
        true,
    );

    new MutationObserver(scheduleStylesheetScan).observe(
        document.head,
        {
            childList: true,
            subtree: true,
        },
    );

    new MutationObserver(
        synchronizeLockedWidthWithApplicationZoom,
    ).observe(
        root,
        {
            attributes: true,
            attributeFilter: ["style"],
        },
    );
})();
