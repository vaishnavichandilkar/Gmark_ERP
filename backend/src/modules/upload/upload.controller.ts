import { BadRequestException, Controller, Get, InternalServerErrorException, Post, Query, UseInterceptors, UploadedFile, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody, ApiConsumes, ApiResponse } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { multerConfig } from './multer.config';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { createUploadSignedParams } from './protected-upload.middleware';

@ApiTags('Uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('upload')
export class UploadController {

    @Get('signed-url')
    @ApiOperation({ summary: 'Generate short-lived HMAC signed URL for an uploaded file' })
    getSignedUrl(@Query('path') filePath: string) {
        const clean = (filePath || '').replace(/^\/+/, '').replace(/^uploads\//, '').replace(/\\/g, '/');
        if (!clean || clean.includes('..') || clean.includes('\0')) {
            throw new BadRequestException('Invalid file path.');
        }
        const secret =
            process.env.UPLOAD_SIGNING_SECRET ||
            process.env.JWT_SECRET ||
            (process.env.NODE_ENV === 'production' ? '' : 'secret');
        if (!secret) {
            throw new InternalServerErrorException('Upload signing secret is not configured.');
        }
        const { query, exp } = createUploadSignedParams(clean, secret, 300);
        return {
            url: `/uploads/${clean}?${query}`,
            expiresAt: new Date(exp * 1000).toISOString(),
        };
    }

    @Post()
    @ApiOperation({ summary: 'Upload a file' })
    @ApiResponse({ status: 201, description: 'File uploaded successfully.' })
    @ApiResponse({ status: 400, description: 'Bad Request. Invalid file type or size.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                file: {
                    type: 'string',
                    format: 'binary',
                },
            },
        },
    })
    @UseInterceptors(FileInterceptor('file', multerConfig))
    uploadFile(@UploadedFile() file: Express.Multer.File) {
        return {
            message: 'File uploaded successfully',
            filename: file.filename,
            path: file.path.replace(/\\/g, '/'),
        };
    }
}
