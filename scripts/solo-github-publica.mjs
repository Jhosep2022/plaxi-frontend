// Lo ejecuta "wrangler deploy" antes de publicar (wrangler.jsonc → build.command).
// Aulix lo publica solo GitHub Actions, que prueba y compila con la clave de PrimeUI. Los builds automáticos de
// Cloudflare compilan sin la clave y pisaban esa versión: por eso salía "Invalid PrimeUI License" en producción.
// WORKERS_CI solo existe dentro de los builds de Cloudflare.
if (process.env.WORKERS_CI) {
  console.error('Publicación cancelada: Aulix se publica desde GitHub Actions. Desconecta este repositorio en Workers → aulix → Settings → Build.');
  process.exit(1);
}
