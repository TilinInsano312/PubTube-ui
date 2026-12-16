# HTTPS de la UI DEV

Abrir https://168.129.179.107:80/ con VITE_API_BASE_URL=/ en el build. La IP pública admite tráfico en el puerto 80. Nginx distingue TLS de HTTP, sirve el desafío ACME por HTTP y redirige el resto a HTTPS. El puerto 443 está configurado en la IP privada de la VM para no ocupar la dirección de Tailscale. Al habilitar 443 en la nube, comprobar desde fuera y cambiar la redirección al origen estándar.

En la VPS, instalar los archivos de esta carpeta en /opt/pubtube-tls con propietario root. Mantener fuera del repositorio el directorio letsencrypt y gateway.crt, copia del certificado público del Gateway obtenida por SSH. Nunca copiar su clave privada. El certificado público de la UI se emite con Certbot, perfil shortlived, --ip-address 168.129.179.107 y webroot /var/www/acme montado desde /opt/pubtube-tls/web. La ruta /.well-known/acme-challenge/ debe ser pública por HTTP antes de solicitarlo.

1. Respaldar configuración y contenedores. Instalar update.sh en /home/ubuntu/pubtube-ui/deploy bajo el bloqueo update.lock. El contenedor estático debe publicar solo en 127.0.0.1:18080.
2. Con los certificados presentes y puertos libres, ejecutar bash start.sh. Validar con docker exec pubtube-tls nginx -t y curl -fsS https://168.129.179.107:80/api/health.
3. Instalar pubtube-cert.service y pubtube-cert.timer en /etc/systemd/system, ejecutar systemctl daemon-reload y systemctl enable --now pubtube-cert.timer. Comprobar systemctl start pubtube-cert.service y la fecha de expiración. El timer comprueba la renovación cada seis horas.
4. Probar en Chrome el login, la recarga y el cierre de sesión. La cookie HttpOnly y Secure pertenece a /api/auth. No registrar valores de cookies ni tokens.

Para revertir la UI, mantener el proxy TLS y restaurar la imagen anterior compatible con el mismo origen en 127.0.0.1:18080. El archivo nginx.conf está montado como archivo individual. Actualizar su contenido en el mismo inodo y probar antes de recargar.
