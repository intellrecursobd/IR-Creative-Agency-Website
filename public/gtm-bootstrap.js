(function (window, document, script, layerName, containerId) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.dataLayer.push({
    "gtm.start": new Date().getTime(),
    event: "gtm.js",
  });

  var firstScript = document.getElementsByTagName(script)[0];
  var gtmScript = document.createElement(script);
  var layerQuery = layerName !== "dataLayer" ? "&l=" + layerName : "";
  gtmScript.async = true;
  gtmScript.src =
    "https://www.googletagmanager.com/gtm.js?id=" + containerId + layerQuery;
  firstScript.parentNode.insertBefore(gtmScript, firstScript);
})(window, document, "script", "dataLayer", "GTM-N8X6PVTK");
