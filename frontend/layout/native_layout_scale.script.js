(function initializeNativeLayoutScale() {
    "use strict";

    const root = document.documentElement;

    if (root.dataset.nativeLayoutScale !== "true") {
        return;
    }

    const REFERENCE_WIDTH = 1536;
    const REFERENCE_SCALE = 0.75;
    const FULL_HD_WIDTH = 1920;
    const ULTRA_HD_WIDTH = 3840;
    const MAX_SCALE = 1.25;
    const widthGrowth = "var(--app-layout-width-growth, 0px)";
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
            /url\([^)]*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(^|[^\w.-])(-?(?:\d+\.?\d*|\.\d+))(px|vh|vw|vmin|vmax)\b/gi,
            (match, prefix, numericValue, unit) => {
                const parsedValue = Number(numericValue);

                if (!Number.isFinite(parsedValue) || parsedValue === 0) {
                    return match;
                }

                const referenceValue = `${formatScaledNumber(
                    parsedValue * REFERENCE_SCALE,
                )}${unit}`;

                // Viewport units already track the window. Keep their reference
                // conversion so viewport-relative offsets and heights stay correct.
                if (unit.toLowerCase() !== "px") {
                    return `${prefix}${referenceValue}`;
                }

                return `${prefix}calc(${referenceValue} + ${parsedValue} * ${widthGrowth})`;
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
                    scaleStylesheet(link.sheet);
                }
            },
            { once: true },
        );
    }

    function scaleStylesheet(stylesheet) {
        if (
            !stylesheet ||
            !isApplicationStylesheet(stylesheet)
        ) {
            return;
        }

        const stylesheetVersion = getStylesheetVersion(stylesheet);

        if (processedSheetVersions.get(stylesheet) === stylesheetVersion) {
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

    // Keep the 1536 CSS-pixel laptop layout and let larger viewports grow it.
    // Above Full HD, grow more gradually up to the 4K viewport limit.
    const fullHdGrowth = (FULL_HD_WIDTH / REFERENCE_WIDTH - 1) * REFERENCE_SCALE;
    const remainingGrowth = MAX_SCALE - REFERENCE_SCALE - fullHdGrowth;
    root.style.setProperty(
        "--app-layout-width-growth",
        `calc(
            clamp(0px, (100vw - ${REFERENCE_WIDTH}px) * ${REFERENCE_SCALE} / ${REFERENCE_WIDTH}, ${fullHdGrowth}px)
            + clamp(0px, (100vw - ${FULL_HD_WIDTH}px) * ${remainingGrowth} / ${ULTRA_HD_WIDTH - FULL_HD_WIDTH}, ${remainingGrowth}px)
        )`,
    );
    // Search uses this factor to cancel the reference conversion of 100vw.
    root.style.setProperty("--app-layout-scale", String(REFERENCE_SCALE));

    for (const [property, fallback] of [
        ["font-size", 12],
        ["--dynamic-card-padding", 16.5],
    ]) {
        const referenceValue = parseFloat(root.style.getPropertyValue(property)) || fallback;
        root.style.setProperty(
            property,
            `calc(${referenceValue}px + ${referenceValue / REFERENCE_SCALE} * ${widthGrowth})`,
        );
    }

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
