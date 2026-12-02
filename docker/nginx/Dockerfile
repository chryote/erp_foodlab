FROM nginx:1.27-alpine

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY backend/public /var/www/html/public
RUN rm -rf /var/www/html/public/storage \
    && ln -sfn /var/www/html/storage/app/public /var/www/html/public/storage
