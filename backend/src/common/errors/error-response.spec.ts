import { BadRequestException, HttpException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { toErrorResponse } from './error-response';

describe('toErrorResponse', () => {
  it('keeps a custom code, message and details', () => {
    const ex = new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Bad',
      details: [{ field: 'a', message: 'b' }],
    });
    expect(toErrorResponse(ex)).toEqual({
      status: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: 'Bad', details: [{ field: 'a', message: 'b' }] } },
    });
  });

  it("maps NestJS's own exceptions to the same shape", () => {
    expect(toErrorResponse(new NotFoundException('Cannot GET /nope'))).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Cannot GET /nope' } },
    });
  });

  it('hides the details of unexpected errors', () => {
    expect(toErrorResponse(new Error('secret stack info'))).toEqual({
      status: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } },
    });
    for (const exception of [
      new InternalServerErrorException('db password wrong'),
      new HttpException('db password wrong', 500),
    ]) {
      expect(toErrorResponse(exception).body.error.message).toBe('Unexpected server error');
    }
  });
});
