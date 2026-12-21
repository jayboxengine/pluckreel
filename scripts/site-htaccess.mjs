// Adds an Apache .htaccess to dist-site/ (for cPanel-style shared hosting): the Terms and Privacy
// pages are client-side routes, so unknown paths must serve index.html; no directory listings.
import { writeFileSync } from 'node:fs'

writeFileSync(new URL('../dist-site/.htaccess', import.meta.url), `Options -Indexes
DirectoryIndex index.html

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^ index.html [L]
</IfModule>

# Hashed assets never change; the page itself should always be fresh.
<IfModule mod_headers.c>
  <FilesMatch "\\.(js|css|woff2)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "\\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
`)
console.log('wrote dist-site/.htaccess')
