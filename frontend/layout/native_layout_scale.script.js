(function initializeNativeLayoutScale() {
    "use strict";

    const root = document.documentElement;

    if (root.dataset.nativeLayoutScale !== "true") {
        return;
    }

    const LAYOUT_SCALE = 0.75;
    const processedSheetVersions = new WeakMap();
    const pendingLinkLoads = new WeakSet();
    const preservedProperties = new Set([
        "--app-viewport-height",
        "--app-viewport-width",
        "--desktop-layout-min-width",
    ]);

    function formatScaledNumber(number) {
        const rounded = Math.round(number * 10000) / 10000;

        if (Object.is(rounded, -0)) {
            return "0";
        }

        return String(rounded);
    }

    function scaleAbsoluteLengths(value) {
        return String(value || "").replace(
            /(^|[^\w.-])(-?(?:\d+\.?\d*|\.\d+))(px|vh|vw|vmin|vmax)\b/gi,
            (match, prefix, numericValue, unit) => {
                const parsedValue = Number(numericValue);

                if (!Number.isFinite(parsedValue) || parsedValue === 0) {
                    return match;
                }

                return `${prefix}${formatScaledNumber(
                    parsedValue * LAYOUT_SCALE,
                )}${unit}`;
            },
        );
    }

    function scaleDeclarationBlock(style) {
        if (!style) {
            return;
        }

        for (const property of Array.from(style)) {
            if (preservedProperties.has(property)) {
                continue;
            }

            const currentValue = style.getPropertyValue(property);
            const scaledValue = scaleAbsoluteLengths(currentValue);

            if (scaledValue === currentValue) {
                continue;
            }

            style.setProperty(
                property,
                scaledValue,
                style.getPropertyPriority(property),
            );
        }
    }

    function scaleRuleList(ruleList) {
        for (const rule of Array.from(ruleList || [])) {
            scaleDeclarationBlock(rule.style);

            if (rule.styleSheet) {
                scaleStylesheet(rule.styleSheet);
            }

            if (rule.cssRules) {
                scaleRuleList(rule.cssRules);
            }
        }
    }

    function isApplicationStylesheet(stylesheet) {
        const ownerNode = stylesheet.ownerNode;

        if (
            ownerNode instanceof HTMLElement &&
            ownerNode.dataset.nativeScale === "preserve"
        ) {
            return false;
        }

        if (ownerNode instanceof HTMLStyleElement) {
            return (
                ownerNode.id === "global-accessibility-styles" ||
                ownerNode.dataset.nativeScale === "application"
            );
        }

        if (!(ownerNode instanceof HTMLLinkElement)) {
            return true;
        }

        try {
            const stylesheetUrl = new URL(ownerNode.href, window.location.href);

            return stylesheetUrl.origin === window.location.origin;
        } catch {
            return false;
        }
    }

    function getStylesheetVersion(stylesheet) {
        const ownerNode = stylesheet?.ownerNode;

        if (ownerNode instanceof HTMLLinkElement) {
            return ownerNode.href;
        }

        if (ownerNode instanceof HTMLStyleElement) {
            return `${ownerNode.id}:${ownerNode.textContent?.length || 0}`;
        }

        return stylesheet?.href || "imported";
    }

    function scaleLinkAfterLoad(link) {
        if (pendingLinkLoads.has(link)) {
            return;
        }

        pendingLinkLoads.add(link);

        link.addEventListener(
            "load",
            () => {
                pendingLinkLoads.delete(link);

                if (link.sheet) {
                    scaleStylesheet(link.sheet, true);
                }
            },
            { once: true },
        );
    }

    function scaleStylesheet(stylesheet, force = false) {
        if (
            !stylesheet ||
            !isApplicationStylesheet(stylesheet)
        ) {
            return;
        }

        const stylesheetVersion = getStylesheetVersion(stylesheet);

        if (
            !force &&
            processedSheetVersions.get(stylesheet) === stylesheetVersion
        ) {
            return;
        }

        try {
            scaleRuleList(stylesheet.cssRules);
            processedSheetVersions.set(stylesheet, stylesheetVersion);

            if (stylesheet.ownerNode instanceof HTMLElement) {
                stylesheet.ownerNode.dataset.nativeScaleStatus = "scaled";
            }
        } catch {
            const ownerNode = stylesheet.ownerNode;

            if (ownerNode instanceof HTMLLinkElement) {
                scaleLinkAfterLoad(ownerNode);
            }
        }
    }

    function scaleLoadedStylesheets() {
        for (const stylesheet of Array.from(document.styleSheets)) {
            scaleStylesheet(stylesheet);
        }
    }

    function scheduleStylesheetScan() {
        window.requestAnimationFrame(scaleLoadedStylesheets);
    }

    root.style.setProperty("--app-layout-scale", String(LAYOUT_SCALE));
    root.style.fontSize = `${16 * LAYOUT_SCALE}px`;

    scaleLoadedStylesheets();

    document.addEventListener(
        "DOMContentLoaded",
        scaleLoadedStylesheets,
        { once: true },
    );

    window.addEventListener(
        "load",
        scaleLoadedStylesheets,
        { once: true },
    );

    new MutationObserver((mutations) => {
        let shouldScanStylesheets = false;

        for (const mutation of mutations) {
            if (
                mutation.type === "attributes" &&
                mutation.target instanceof HTMLLinkElement
            ) {
                scaleLinkAfterLoad(mutation.target);
                continue;
            }

            if (mutation.type !== "childList") {
                continue;
            }

            shouldScanStylesheets = true;

            for (const addedNode of Array.from(mutation.addedNodes)) {
                if (addedNode instanceof HTMLLinkElement) {
                    scaleLinkAfterLoad(addedNode);
                }

                if (addedNode instanceof Element) {
                    addedNode
                        .querySelectorAll('link[rel="stylesheet"]')
                        .forEach(scaleLinkAfterLoad);
                }
            }
        }

        if (shouldScanStylesheets) {
            scheduleStylesheetScan();
        }
    }).observe(
        document.head,
        {
            attributeFilter: ["href"],
            attributes: true,
            childList: true,
            subtree: true,
        },
    );
})();
