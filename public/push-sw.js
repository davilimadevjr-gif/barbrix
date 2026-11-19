// Avisos push do Barbrix (roda junto com o cache do app instalável).
self.addEventListener("push", (event) => {
  let titulo = "Novo agendamento";
  let corpo = "Um cliente acabou de reservar um horário.";
  let url = "/painel/agenda";
  let tag = "novo-agendamento";
  try {
    if (event.data) {
      const dados = event.data.json();
      titulo = dados.title || titulo;
      corpo = dados.body || corpo;
      url = dados.url || url;
      tag = dados.tag || tag;
    }
  } catch {
    // push sem conteúdo: usamos o texto padrão
  }
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: "/icon-512.png",
      badge: "/favicon.png",
      tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || "/painel";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientes) => {
      for (const c of clientes) {
        if ("focus" in c) {
          c.navigate(destino);
          return c.focus();
        }
      }
      return self.clients.openWindow(destino);
    }),
  );
});
