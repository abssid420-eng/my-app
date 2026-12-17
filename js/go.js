// share pages (/c/…, /b/…): send the visitor into the app; crawlers do not run this
location.replace(document.currentScript.dataset.to);
