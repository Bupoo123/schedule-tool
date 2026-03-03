module.exports = {
  apps: [
    {
      name: 'schedule-tool',
      script: 'server/index.mjs',
      cwd: '/var/www/schedule-tool/current',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env_file: '/var/www/schedule-tool/.env',
      env: {
        NODE_ENV: 'production',
        PORT: 8787,
        BASE_PATH: '/schedule-tool',
      },
    },
  ],
};
