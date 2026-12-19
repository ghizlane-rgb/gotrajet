# Third-party scripts (unmodified)

Loaded on demand by `js/ecom.js` (tracking QR code). Served from the site itself: the CSP allows scripts from `'self'` only.

| File | Package | Licence | Use |
| --- | --- | --- | --- |
| `qrcode.js` | qrcode-generator 1.4.4, Kazuhiko Arase | MIT (header of the file) | Draws the tracking QR code (SVG) |
| `jsQR.js` | jsqr 1.4.0, Cosmo Wolfe | Apache-2.0 (`jsQR.LICENSE.txt`) | Reads the QR code from the camera when the browser has no `BarcodeDetector` (Safari, Firefox) |

To update: `npm pack <package>@<version>` into an empty folder, check the file, copy it here.
