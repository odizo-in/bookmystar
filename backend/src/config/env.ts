import dotenv from 'dotenv';
dotenv.config();

export const ENV = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
  DATABASE_URL: process.env.DATABASE_URL || 'mongodb://localhost:27017/bookmystar',

  JWT: {
    ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'bookmystar_super_secure_access_token_jwt_secret_2026_prod',
    REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'bookmystar_super_secure_refresh_token_jwt_secret_2026_prod',
    ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',

  RAZORPAY: {
    KEY_ID: process.env.RAZORPAY_KEY_ID || 'rzp_test_bookmystar2026',
    KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || 'rzp_secret_dummy_replace_with_actual',
    WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_key_demo',
  },

  CLOUDINARY: {
    CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || 'bookmystar-media',
    API_KEY: process.env.CLOUDINARY_API_KEY || '123456789012345',
    API_SECRET: process.env.CLOUDINARY_API_SECRET || 'sample_secret_key_bookmystar',
  },

  SMTP: {
    HOST: process.env.SMTP_HOST || 'smtp.mailtrap.io',
    PORT: parseInt(process.env.SMTP_PORT || '2525', 10),
    USER: process.env.SMTP_USER || 'test_user',
    PASSWORD: process.env.SMTP_PASSWORD || 'test_password',
    FROM: process.env.EMAIL_FROM || '"BookMyStar India" <notifications@bookmystar.in>',
  },

  WEBRTC: {
    STUN_SERVER_URL: process.env.STUN_SERVER_URL || 'stun:stun.l.google.com:19302',
    TURN_SERVER_URL: process.env.TURN_SERVER_URL || '',
    TURN_USERNAME: process.env.TURN_USERNAME || '',
    TURN_PASSWORD: process.env.TURN_PASSWORD || '',
  },
};
