import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ErrorFilter } from './common/error.filter.js';
import { securityHeaders } from './security/headers.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().disable('x-powered-by'); // do not advertise "Express"
  app.use(securityHeaders);
  app.setGlobalPrefix('api');
  // Exact-origin allowlist (never "*"), only the verbs and headers the dashboard uses, preflight cached for 10 minutes.
  // Production with CORS_ORIGINS unset = no browser origin allowed (fail closed), never a localhost fallback.
  const corsDefault = process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000';
  if (process.env.NODE_ENV === 'production' && !process.env.CORS_ORIGINS) console.error('CORS_ORIGINS is not set: browsers are blocked');
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? corsDefault).split(',').map((o) => o.trim()).filter(Boolean),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ErrorFilter());
  await app.listen(Number(process.env.PORT ?? 3001));
}
void bootstrap();
