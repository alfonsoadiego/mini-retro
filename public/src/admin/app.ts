import { LitElement, html } from "lit";
import { getCurrentUser, redirectToLogin, type UserInfo } from "../shared/auth.ts";
import "./components/board-list.ts";
import "./components/board-create-dialog.ts";

export class RetroAdminApp extends LitElement {
  static properties = {
    user: { state: true },
    loading: { state: true },
    showCreateDialog: { state: true },
    authError: { state: true },
  };

  declare user: UserInfo | null;
  declare loading: boolean;
  declare showCreateDialog: boolean;
  declare authError: string;

  createRenderRoot() { return this; }

  constructor() {
    super();
    this.user = null;
    this.loading = true;
    this.showCreateDialog = false;
    this.authError = "";
  }

  async connectedCallback() {
    super.connectedCallback();
    this.user = await getCurrentUser();
    this.loading = false;

    if (this.user && !this.user.roles.includes("retro-admin")) {
      this.authError = "Your account does not have the retro-admin role.";
    }
  }

  render() {
    if (this.loading) {
      return html`
        <div class="login-screen">
          <div class="login-card glass">
            <h1 class="login-title">Mini Retro</h1>
            <p class="login-subtitle">Loading...</p>
          </div>
        </div>
      `;
    }

    if (!this.user) {
      return html`
        <div class="login-screen">
          <div class="login-card glass">
            <h1 class="login-title">Mini Retro</h1>
            <p class="login-subtitle">Collaborative retrospective boards</p>
            <button class="btn btn-primary login-btn" @click=${() => redirectToLogin()}>
              Sign in with Keycloak
            </button>
          </div>
        </div>
      `;
    }

    if (this.authError) {
      return html`
        <div class="login-screen">
          <div class="login-card glass">
            <h1 class="login-title">Mini Retro</h1>
            <p style="color: var(--accent-red); margin-bottom: 16px;">${this.authError}</p>
            <p class="login-subtitle">Logged in as <strong>${this.user.name}</strong></p>
            <button class="btn btn-ghost" style="margin-top: 16px;" @click=${this._logout}>
              Sign out
            </button>
          </div>
        </div>
      `;
    }

    const initial = this.user.name.charAt(0).toUpperCase();

    return html`
      <div class="admin-layout">
        <header class="admin-header">
          <h1>Mini Retro</h1>
          <div class="user-info">
            <span>${this.user.name}</span>
            <div class="user-avatar">${initial}</div>
            <button class="btn btn-ghost" style="padding:6px 10px;font-size:0.75rem" @click=${this._logout}>
              Logout
            </button>
          </div>
        </header>

        <retro-board-list
          @create-board=${() => (this.showCreateDialog = true)}
        ></retro-board-list>

        ${this.showCreateDialog
          ? html`<retro-board-create-dialog
              @close=${() => (this.showCreateDialog = false)}
              @created=${this._onBoardCreated}
            ></retro-board-create-dialog>`
          : null}
      </div>
    `;
  }

  private async _logout() {
    await fetch("/auth/logout", { method: "POST" });
    this.user = null;
    this.authError = "";
  }

  private _onBoardCreated() {
    this.showCreateDialog = false;
    const list = this.querySelector("retro-board-list");
    if (list) (list as any).refresh();
  }
}
customElements.define("retro-admin-app", RetroAdminApp);
