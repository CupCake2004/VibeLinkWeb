type CardVariant = "actual" | "accent";

type Action = {
    label: string;
    detail: string;
    icon: string;
};

const logIn: Action = {
    label: "Conectează-te",
    detail: "Intră în contul tău VibeLink",
    icon: "log-in",
};

const signUp: Action = {
    label: "Creează un cont",
    detail: "Înregistrează-te în câțiva pași",
    icon: "user-round-plus",
};

const styles = String.raw`
#vibelink-card-preview {
    --preview-text: light-dark(#1a1a1a, #fff);
    --preview-muted: light-dark(#515665, #c1cad6);
    --preview-border: light-dark(#d9deeb, #3a485c);
    --preview-accent: light-dark(#6641b2, #e29bf2);
    --preview-action: light-dark(#6641b2, #d083e3);
    --preview-action-text: light-dark(#fff, #251331);
    --preview-card: light-dark(#f9faff, #243244);
    --preview-secondary: light-dark(#f0edf9, #2d3e53);
    --preview-hover: light-dark(#ece4f8, #3b4a60);
    --preview-shadow: light-dark(#2c1f5020, #090d1a6b);
    color-scheme: light dark;
    color: var(--preview-text);
    font-family: Roboto, system-ui, sans-serif;
}
#vibelink-card-preview * { box-sizing: border-box; }
#vibelink-card-preview .vibe-stage {
    display: grid;
    place-items: center;
    min-height: 412px;
    padding: 20px 12px;
}
#vibelink-card-preview .vibe-panel {
    width: min(100%, 410px);
    padding: clamp(20px, 5vw, 33px);
    border: 1px solid var(--preview-border);
    border-radius: 22px;
    background: var(--preview-card);
    box-shadow: 0 12px 36px var(--preview-shadow);
}
#vibelink-card-preview .vibe-heading {
    margin: 0;
    font-size: clamp(23px, 5vw, 30px);
    font-weight: 800;
    letter-spacing: -.035em;
    line-height: 1.15;
}
#vibelink-card-preview .vibe-intro {
    margin: 8px 0 22px;
    color: var(--preview-muted);
    font-size: 14px;
    line-height: 1.45;
}
#vibelink-card-preview .vibe-panel-actual { text-align: center; }
#vibelink-card-preview .vibe-actions { display: grid; gap: 10px; }
#vibelink-card-preview .vibe-action {
    display: flex;
    align-items: center;
    gap: 11px;
    width: 100%;
    min-height: 52px;
    padding: 8px 13px;
    border: 1px solid var(--preview-border);
    border-radius: 28px;
    background: transparent;
    color: var(--preview-text);
    font: inherit;
    text-align: left;
}
#vibelink-card-preview .vibe-action:hover { background: var(--preview-hover); }
#vibelink-card-preview .vibe-icon {
    display: inline-grid;
    place-items: center;
    flex: 0 0 32px;
    height: 32px;
    border-radius: 10px;
    background: var(--preview-secondary);
    color: var(--preview-accent);
}
#vibelink-card-preview .vibe-copy { flex: 1; min-width: 0; }
#vibelink-card-preview .vibe-copy strong { display: block; font-size: 14px; }
#vibelink-card-preview .vibe-copy small {
    display: block;
    margin-top: 3px;
    color: var(--preview-muted);
    font-size: 12px;
}
#vibelink-card-preview .vibe-arrow { color: var(--preview-accent); }
#vibelink-card-preview .vibe-divider {
    margin: 14px 0;
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--preview-muted);
    font-size: 12px;
}
#vibelink-card-preview .vibe-divider::before,
#vibelink-card-preview .vibe-divider::after {
    content: "";
    height: 1px;
    flex: 1;
    background: var(--preview-border);
}
#vibelink-card-preview .vibe-guest { justify-content: center; font-size: 13px; }
#vibelink-card-preview .vibe-panel-accent .vibe-action { border-radius: 13px; min-height: 48px; }
#vibelink-card-preview .vibe-panel-accent .vibe-login {
    border-color: transparent;
    background: var(--preview-action);
    color: var(--preview-action-text);
}
#vibelink-card-preview .vibe-panel-accent .vibe-login:hover {
    background: color-mix(in srgb, var(--preview-action) 88%, var(--preview-action-text));
}
#vibelink-card-preview .vibe-login .vibe-arrow { color: inherit; }
#vibelink-card-preview .vibe-panel-accent .vibe-guest {
    margin-top: 7px;
    min-height: 44px;
    border-color: transparent;
    color: var(--preview-accent);
    text-decoration: underline;
    text-underline-offset: 3px;
}
#vibelink-card-preview .vibe-legal {
    margin: 14px 0 0;
    color: var(--preview-muted);
    text-align: center;
    font-size: 12px;
    line-height: 1.45;
}
#vibelink-card-preview .vibe-feedback {
    min-height: 18px;
    margin: 7px 0 0;
    color: var(--preview-muted);
    text-align: center;
    font-size: 12px;
}
`;

function actionButton(action: Action, variant: CardVariant, primary = false): string {
    const isActual = variant === "actual";
    return `<button type="button" class="vibe-action${primary ? " vibe-login" : ""}" data-vibe-action>
        ${isActual ? `<span class="vibe-icon"><i data-lucide="${action.icon}" aria-hidden="true"></i></span>` : ""}
        <span class="vibe-copy">
            <strong>${action.label}</strong>
            ${isActual ? `<small>${action.detail}</small>` : ""}
        </span>
        ${isActual || primary ? '<span class="vibe-arrow" aria-hidden="true">→</span>' : ""}
    </button>`;
}

function card(variant: CardVariant, title: string): string {
    const isActual = variant === "actual";
    return `<section data-variant="${title}" aria-label="${title}"${isActual ? "" : " hidden"}>
    <div class="vibe-stage">
        <article class="vibe-panel vibe-panel-${variant}" aria-label="Autentificare VibeLink">
            <h2 class="vibe-heading">Bun venit la VibeLink</h2>
            <p class="vibe-intro">${isActual ? "Alege cum vrei să continui." : "Intră în contul tău sau alătură-te comunității."}</p>
            <div class="vibe-actions">
                ${actionButton(logIn, variant, !isActual)}
                ${actionButton(signUp, variant)}
            </div>
            ${isActual ? '<div class="vibe-divider" aria-hidden="true">SAU</div>' : ""}
            <button class="vibe-action vibe-guest" type="button" data-vibe-action>Continuă ca invitat</button>
            <p class="vibe-legal">Termeni și condiții · Politica de confidențialitate</p>
            <p class="vibe-feedback" role="status"></p>
        </article>
    </div>
</section>`;
}

export function renderCardDesignComparison(): string {
    return `<style>${styles}</style>
<div id="vibelink-card-preview" lang="ro">
    <div class="viz-carousel viz-dotted-background" aria-label="Variante pentru cardul VibeLink"
        data-previous-label="Varianta anterioară" data-next-label="Varianta următoare">
        ${card("actual", "Cardul actual")}
        ${card("accent", "Accent pe conectare")}
    </div>
</div>
<script>
(() => {
    const root = document.getElementById("vibelink-card-preview");
    root.querySelectorAll("[data-vibe-action]").forEach((button) => {
        button.addEventListener("click", () => {
            const label = button.querySelector("strong")?.textContent || button.textContent.trim();
            button.closest(".vibe-panel").querySelector(".vibe-feedback").textContent = "Acțiune în previzualizare — " + label;
        });
    });
})();
</script>`;
}

if (import.meta.main) {
    process.stdout.write(renderCardDesignComparison() + "\n");
}
