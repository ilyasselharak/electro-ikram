import Script from "next/script";

const GTM_ID = "GTM-TKWD56C4";

/**
 * Google Tag Manager container, loaded once on every page after it becomes interactive.
 * Uses Google's official inline loader: it pushes {'gtm.start', event:'gtm.js'} to the
 * dataLayer before it injects gtm.js, so "All Pages" / "Initialization" triggers fire.
 */
export function GoogleTagManager() {
  return (
    <Script id="gtm-init" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
    </Script>
  );
}

/** No-JavaScript fallback. Render it as the first child of <body>. */
export function GoogleTagManagerNoScript() {
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
      />
    </noscript>
  );
}
