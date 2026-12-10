/*
 * Path the app is mounted on, without the trailing slash ('' at the root).
 *
 * The server writes it into the page's <base> tag (see src/server/frontend.ts),
 * so it is right both on direct access and behind Home Assistant's ingress.
 */
const basename = new URL(document.baseURI).pathname.replace(/\/$/, '')

export default basename
