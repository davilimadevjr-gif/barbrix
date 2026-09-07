// Avisos push do Barbrix (roda junto com o cache do app instalável).
self.addEventListener("push", (event) => {
  let titulo = "Novo agendamento";
  let corpo = "Um cliente acabou de reservar um horário.";
  try {
    if (event.data) {
      const dados = event.data.json();
      titulo = dados.title || titulo;
      corpo = dados.body || corpo;
    }
  } catch {
    // push sem conteúdo: usamos o texto padrão
  }
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: corpo,
      icon: "/icon-512.png",
      badge: "/favicon.png",
      tag: "novo-agendamento",
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: "/painel/agenda" },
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
