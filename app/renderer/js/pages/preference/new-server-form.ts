import {dialog} from "@electron/remote";

import {html} from "../../../../common/html.ts";
import * as LinkUtil from "../../../../common/link-util.ts";
import {t} from "../../../../common/translation-util.ts";
import {generateNodeFromHtml} from "../../components/base.ts";
import {ipcRenderer} from "../../typed-ipc-renderer.ts";
import * as DomainUtil from "../../utils/domain-util.ts";

type NewServerFormProperties = {
  $root: Element;
  onChange: () => void;
};

const zulipCloudDomain = "zulipchat.com";
const minSubdomainLength = 3;
const maxSubdomainLength = 40;

// Returns the URL for a Zulip Cloud organization name like "my-org", or
// undefined for anything else. These are the server's rules for new
// subdomains:
// https://github.com/zulip/zulip/blob/4ea5f6378072e375fe1d4a5e20bcb37ae0f061d8/zerver/forms.py#L94-L99
// https://github.com/zulip/zulip/blob/4ea5f6378072e375fe1d4a5e20bcb37ae0f061d8/zerver/models/realms.py#L174
function getZulipCloudUrl(input: string): string | undefined {
  const subdomain = input.trim();
  if (
    subdomain.startsWith("-") ||
    subdomain.endsWith("-") ||
    !/^[\d\-a-z]+$/v.test(subdomain) ||
    subdomain.length < minSubdomainLength ||
    subdomain.length > maxSubdomainLength
  ) {
    return undefined;
  }

  return `https://${subdomain}.${zulipCloudDomain}`;
}

export function initNewServerForm({
  $root,
  onChange,
}: NewServerFormProperties): void {
  const $newServerForm = generateNodeFromHtml(html`
    <div class="server-input-container">
      <div class="title">${t.__("Organization URL")}</div>
      <div class="add-server-info-row">
        <div class="new-server-url-field">
          <input
            class="setting-input-value"
            autofocus
            aria-describedby="new-server-url-suffix"
            placeholder="${t.__(
              "your-organization.zulipchat.com or zulip.your-organization.com",
            )}"
          />
          <div class="new-server-url-preview">
            <span class="new-server-url-mirror" aria-hidden="true"></span
            ><span
              class="new-server-url-suffix"
              id="new-server-url-suffix"
            ></span>
          </div>
        </div>
      </div>
      <div class="server-center">
        <button id="connect">${t.__("Connect")}</button>
      </div>
      <div class="server-center">
        <div class="divider">
          <hr class="left" />
          ${t.__("OR")}
          <hr class="right" />
        </div>
      </div>
      <div class="server-center">
        <button id="open-create-org-link">
          ${t.__("Create a new organization")}
        </button>
      </div>
      <div class="server-center">
        <div class="server-network-option">
          <span id="open-network-settings"
            >${t.__("Network and Proxy Settings")}</span
          >
          <i class="material-icons open-network-button">open_in_new</i>
        </div>
      </div>
    </div>
  `);
  const $saveServerButton: HTMLButtonElement =
    $newServerForm.querySelector("#connect")!;
  $root.textContent = "";
  $root.append($newServerForm);
  const $newServerUrl: HTMLInputElement = $newServerForm.querySelector(
    "input.setting-input-value",
  )!;
  const $preview: HTMLElement = $newServerForm.querySelector(
    ".new-server-url-preview",
  )!;
  const $mirror: HTMLElement = $newServerForm.querySelector(
    ".new-server-url-mirror",
  )!;
  const $suffix: HTMLElement = $newServerForm.querySelector(
    ".new-server-url-suffix",
  )!;

  // Keep the suffix lined up with the typed text when the input scrolls.
  function syncPreviewScroll(): void {
    $preview.scrollLeft = $newServerUrl.scrollLeft;
  }

  // Show the Zulip Cloud domain after an organization name, pushed into
  // place by an invisible copy of the typed text. The input's
  // aria-describedby points at the suffix, which is empty unless shown.
  function updateSuffix(): void {
    const isZulipCloud = getZulipCloudUrl($newServerUrl.value) !== undefined;
    $newServerUrl.classList.toggle(
      "new-server-url-room-for-suffix",
      isZulipCloud,
    );
    $mirror.textContent = isZulipCloud ? $newServerUrl.value : "";
    $suffix.textContent = isZulipCloud ? `.${zulipCloudDomain}` : "";
    // Making room for the suffix doesn't scroll pasted text back into
    // view, so do that when the cursor is at the end.
    if ($newServerUrl.selectionEnd === $newServerUrl.value.length) {
      $newServerUrl.scrollLeft = $newServerUrl.scrollWidth;
    }

    syncPreviewScroll();
  }

  async function submitFormHandler(): Promise<void> {
    $saveServerButton.textContent = t.__("Connecting…");
    let serverConfig;
    try {
      const url = $newServerUrl.value.trim();
      serverConfig = await DomainUtil.checkDomain(getZulipCloudUrl(url) ?? url);
    } catch (error: unknown) {
      $saveServerButton.textContent = t.__("Connect");
      await dialog.showMessageBox({
        type: "error",
        message:
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : t.__("Unknown error"),
        buttons: [t.__("OK")],
      });
      return;
    }

    await DomainUtil.addDomain(serverConfig);
    onChange();
  }

  $saveServerButton.addEventListener("click", () => {
    void submitFormHandler();
  });
  $newServerUrl.addEventListener("keypress", (event) => {
    if (event.key === "Enter") {
      void submitFormHandler();
    }
  });
  $newServerUrl.addEventListener("input", updateSuffix);
  $newServerUrl.addEventListener("scroll", syncPreviewScroll);

  // Open create new org link in default browser
  const link = "https://zulip.com/new/";
  const externalCreateNewOrgElement = $root.querySelector(
    "#open-create-org-link",
  )!;
  externalCreateNewOrgElement.addEventListener("click", () => {
    void LinkUtil.openBrowser(new URL(link));
  });

  const networkSettingsId = $root.querySelector(".server-network-option")!;
  networkSettingsId.addEventListener("click", () => {
    ipcRenderer.send("forward-message", "open-network-settings");
  });
}
