import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { setupSwagger } from './config/swagger.config';
import { ValidationPipe } from '@nestjs/common';
import { GlobalExceptionFilter } from './common/exceptions/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { createProtectedUploadsMiddleware } from './modules/upload/protected-upload.middleware';
import * as path from 'path';
import helmet from 'helmet';

(BigInt.prototype as any).toJSON = function () {
    return this.toString();
};

// Start gracefully - dev otp update
async function bootstrap() {
    const app = await NestFactory.create(AppModule);

    if (process.env.NODE_ENV === 'production') {
        const required = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'INTEGRATION_SERVICE_SECRET'];
        const missing = required.filter((k) => !process.env[k] || process.env[k]!.length < 16);
        if (missing.length > 0) {
            throw new Error(
                `[SecurityBootstrap] Refusing production startup: missing or weak required secrets (${missing.join(', ')}).`,
            );
        }
    }

    // Protected upload access (requires Bearer JWT or HMAC signed upload URL; blocks traversal)
    app.use(
        '/uploads',
        createProtectedUploadsMiddleware({
            uploadsRoot: path.join(process.cwd(), 'uploads'),
        }),
    );

    // Secure HTTP Headers
    app.use(helmet({
        crossOriginEmbedderPolicy: false,
        contentSecurityPolicy: false, // Turn off CSP if swagger docs are served
    }));

    // Global Config
    app.setGlobalPrefix('api/v1');
    
    // Secure CORS (fail closed in production if CORS_ORIGIN unset)
    const corsOrigin = process.env.CORS_ORIGIN;
    const allowedOrigins = corsOrigin
        ? corsOrigin.split(',').map((o) => o.trim()).filter(Boolean)
        : [];
    app.enableCors({
        origin:
            allowedOrigins.length > 0
                ? allowedOrigins
                : process.env.NODE_ENV === 'production'
                  ? false
                  : true,
        credentials: true,
        methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
        allowedHeaders:
            'Content-Type,Accept,Authorization,x-session-id,ngrok-skip-browser-warning,X-Integration-Service,X-Integration-Timestamp,X-Integration-Signature',
    });

    if (process.env.NODE_ENV === 'production' && allowedOrigins.length === 0) {
        console.warn('[SecurityBootstrap] Warning: CORS_ORIGIN is not set in production; cross-origin requests are denied.');
    }

    app.use((req, res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - Content-Type: ${req.headers['content-type']}`);
        next();
    });

    // Validation
    app.useGlobalPipes(new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
    }));

    // Global Interceptors & Filters
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());

    // Enable Graceful Shutdown
    app.enableShutdownHooks();

    // Swagger (disabled in production unless explicitly enabled)
    if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
        setupSwagger(app);
    }

    const configService = app.get(ConfigService);
    const port = configService.get('PORT') || configService.get('port') || 3001;
    await app.listen(port);
    console.log(`Application is running on: http://localhost:${port}`);
    console.log(`Swagger Docs available at: http://localhost:${port}${process.env.SWAGGER_PATH || '/api/docs'}`);
}
bootstrap();
