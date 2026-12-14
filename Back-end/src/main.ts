import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  // Documentation OpenAPI : interface sur /api, JSON sur /api-json.
  // Les routes Swagger ne passent pas par les guards : on ne les expose donc
  // pas en production.
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('DataShare API')
      .setDescription(
        'API de partage de fichiers : comptes, dépôt, liens de partage et téléchargement.',
      )
      .setVersion('1.0')
      // Bouton « Authorize » : jeton JWT renvoyé par /auth/login.
      .addBearerAuth({
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      })
      .build();

    // Le document est généré à la première requête, pas au démarrage.
    const documentFactory = () => SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, documentFactory);
  }

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
