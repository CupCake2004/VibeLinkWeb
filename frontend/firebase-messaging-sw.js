/* global firebase */

importScripts(
  "https://www.gstatic.com/firebasejs/10.11.1/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.11.1/firebase-messaging-compat.js",
);

firebase.initializeApp({
  apiKey: "AIzaSyDBCdtiar9mhpJOUvQZlhHj5Vv38PSZhjE",
  authDomain: "vibelink3-888ba.firebaseapp.com",
  projectId: "vibelink3-888ba",
  storageBucket: "vibelink3-888ba.firebasestorage.app",
  messagingSenderId: "349281218255",
  appId: "1:349281218255:web:66a74d8efb342ab8f411ba",
});

const messaging = firebase.messaging();
const frontendPathMatch = self.location.pathname.match(/^(.*\/frontend\/)/);
const securityAlertsUrl = `${frontendPathMatch?.[1] || "/"}app/app.html?openSettings=security_alerts`;

messaging.onBackgroundMessage((payload) => {
  if (payload.notification) {
    return;
  }

  const title = String(
    payload.data?.title || "VibeLink Security",
  );
  const options = {
    body: String(payload.data?.body || ""),
    tag: payload.data?.alertId
      ? `security-alert-${payload.data.alertId}`
      : "security-alert",
    data: {
      url: payload.data?.url || securityAlertsUrl,
      alertId: payload.data?.alertId || "",
    },
    renotify: payload.data?.severity === "critical",
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || securityAlertsUrl,
    self.location.origin,
  ).href;

  event.waitUntil(
    self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    }).then((clients) => {
      const matchingClient = clients.find((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });

      if (matchingClient) {
        return matchingClient.navigate(targetUrl)
          .then((navigatedClient) => (
            navigatedClient || matchingClient
          ).focus())
          .catch(() => matchingClient.focus().then(() => {
            matchingClient.postMessage({
              type: "vibelink:open-security-alert",
              url: targetUrl,
              alertId: event.notification.data?.alertId || "",
            });
          }));
      }

      return self.clients.openWindow(targetUrl);
    }),
  );
});
