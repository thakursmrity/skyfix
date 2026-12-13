// Shows Skyfix alerts and opens the chosen email when one is clicked.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const id = event.notification.data && event.notification.data.id;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((all) => {
      if (all.length) {
        all[0].postMessage({ type: "open-email", id });
        return all[0].focus();
      }
      return self.clients.openWindow("/?open=" + encodeURIComponent(id));
    }),
  );
});
