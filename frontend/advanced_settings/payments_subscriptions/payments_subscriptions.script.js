const PaymentsSubscriptionsPage = {
  root: null,
  infoButton: null,
  tooltipWrapper: null,
  eventController: null,

  getTranslation(key) {
    return (
      window.LanguageProvider
        ?.getText?.(key) ||
      key
    );
  },

  translatePage() {
    window.LanguageProvider
      ?.translatePage?.();

    if (!this.root) {
      return;
    }

    this.root
      .querySelectorAll(
        "[data-i18n]",
      )
      .forEach((element) => {
        element.textContent =
          this.getTranslation(
            element.dataset.i18n,
          );
      });

    this.root
      .querySelectorAll(
        "[data-i18n-aria-label]",
      )
      .forEach((element) => {
        element.setAttribute(
          "aria-label",
          this.getTranslation(
            element.dataset
              .i18nAriaLabel,
          ),
        );
      });
  },

  setTooltipOpen(shouldOpen) {
    if (
      !this.infoButton ||
      !this.tooltipWrapper
    ) {
      return;
    }

    this.tooltipWrapper
      .classList.toggle(
        "is-open",
        shouldOpen,
      );

    this.infoButton
      .setAttribute(
        "aria-expanded",
        String(shouldOpen),
      );
  },

  handleRootClick(event) {
    const infoButton =
      event.target.closest(
        "#payments-subscriptions-info",
      );

    if (
      !infoButton ||
      !this.root?.contains(
        infoButton,
      )
    ) {
      return;
    }

    this.setTooltipOpen(
      !this.tooltipWrapper
        ?.classList.contains(
          "is-open",
        ),
    );
  },

  handleFocusIn(event) {
    if (
      event.target.closest(
        "#payments-subscriptions-info",
      )
    ) {
      this.setTooltipOpen(true);
    }
  },

  handleFocusOut(event) {
    if (
      this.tooltipWrapper
        ?.contains(
          event.relatedTarget,
        )
    ) {
      return;
    }

    this.setTooltipOpen(false);
  },

  handleDocumentClick(event) {
    if (
      !this.tooltipWrapper
        ?.classList.contains(
          "is-open",
        ) ||
      this.tooltipWrapper
        .contains(event.target)
    ) {
      return;
    }

    this.setTooltipOpen(false);
  },

  handleKeydown(event) {
    if (
      event.key !== "Escape" ||
      !this.tooltipWrapper
        ?.classList.contains(
          "is-open",
        )
    ) {
      return;
    }

    this.setTooltipOpen(false);
    this.infoButton?.focus({
      preventScroll: true,
    });
  },

  refresh() {
    if (!this.root) {
      return;
    }

    this.translatePage();
  },

  init(
    containerId =
      "settings-subpage-content",
  ) {
    const container =
      document.getElementById(
        containerId,
      );
    const root =
      container?.matches?.(
        "#payments-subscriptions",
      )
        ? container
        : container
            ?.querySelector?.(
              "#payments-subscriptions",
            ) ||
          document.getElementById(
            "payments-subscriptions",
          );

    if (!root) {
      console.warn(
        "Payments and Subscriptions root was not found.",
      );
      return;
    }

    if (
      this.root &&
      this.root !== root
    ) {
      this.destroy();
    }

    if (
      root.dataset.ready ===
      "true"
    ) {
      this.root = root;
      this.refresh();
      return;
    }

    const infoButton =
      root.querySelector(
        "#payments-subscriptions-info",
      );
    const tooltipWrapper =
      root.querySelector(
        ".payments-subscriptions__tooltip-wrapper",
      );

    if (
      !infoButton ||
      !tooltipWrapper
    ) {
      console.error(
        "Payments and Subscriptions structure is incomplete.",
      );
      return;
    }

    this.root = root;
    this.infoButton = infoButton;
    this.tooltipWrapper =
      tooltipWrapper;
    this.eventController =
      new AbortController();

    const {
      signal,
    } = this.eventController;

    root.dataset.ready = "true";

    root.addEventListener(
      "click",
      (event) => {
        this.handleRootClick(event);
      },
      {
        signal,
      },
    );

    root.addEventListener(
      "focusin",
      (event) => {
        this.handleFocusIn(event);
      },
      {
        signal,
      },
    );

    tooltipWrapper.addEventListener(
      "focusout",
      (event) => {
        this.handleFocusOut(event);
      },
      {
        signal,
      },
    );

    document.addEventListener(
      "click",
      (event) => {
        this.handleDocumentClick(
          event,
        );
      },
      {
        signal,
      },
    );

    document.addEventListener(
      "keydown",
      (event) => {
        this.handleKeydown(event);
      },
      {
        signal,
      },
    );

    window.addEventListener(
      "vibelink:language-changed",
      () => {
        this.refresh();
      },
      {
        signal,
      },
    );

    this.translatePage();
  },

  destroy() {
    this.setTooltipOpen(false);
    this.eventController?.abort();
    this.root?.removeAttribute(
      "data-ready",
    );

    this.root = null;
    this.infoButton = null;
    this.tooltipWrapper = null;
    this.eventController = null;
  },
};

export function initPaymentsSubscriptions(
  containerId =
    "settings-subpage-content",
) {
  PaymentsSubscriptionsPage.init(
    containerId,
  );
}

export function destroyPaymentsSubscriptions() {
  PaymentsSubscriptionsPage.destroy();
}

window.initPaymentsSubscriptions =
  initPaymentsSubscriptions;

window.destroyPaymentsSubscriptions =
  destroyPaymentsSubscriptions;
