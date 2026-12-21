// Adds an Apache .htaccess to dist-site/ (for cPanel-style shared hosting): the Terms and Privacy
// pages are client-side routes, so unknown paths must serve index.html.
// Every directive is wrapped in <IfModule>, and there is no "Options" line: shared hosts often don't let
// .htaccess change Options (AllowOverride), and Apache then fails the whole folder with a 500.
import { writeFileSync } from 'node:fs'

writeFileSync(new URL('../dist-site/.htaccess', import.meta.url), `<IfModule mod_dir.c>
  DirectoryIndex index.html
</IfModule>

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
