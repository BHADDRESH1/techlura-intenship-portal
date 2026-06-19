from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from typing import Any, List, Union

class TechluraException(Exception):
    """Base exception class for business rules violations"""
    def __init__(self, message: str, status_code: int = 400, errors: List[Any] = None):
        self.message = message
        self.status_code = status_code
        self.errors = errors or []
        super().__init__(message)

class NotFoundException(TechluraException):
    def __init__(self, message: str = "Resource not found"):
        super().__init__(message, status_code=status.HTTP_404_NOT_FOUND)

class UnauthorizedException(TechluraException):
    def __init__(self, message: str = "Unauthorized access"):
        super().__init__(message, status_code=status.HTTP_401_UNAUTHORIZED)

class ForbiddenException(TechluraException):
    def __init__(self, message: str = "Operation forbidden"):
        super().__init__(message, status_code=status.HTTP_403_FORBIDDEN)

class ValidationException(TechluraException):
    def __init__(self, message: str = "Validation failed", errors: List[Any] = None):
        super().__init__(message, status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, errors=errors)

def setup_exception_handlers(app: FastAPI):
    """
    Registers global exception hooks for FastAPI to envelope responses:
    Success: { "success": true, "message": "...", "data": {...} }
    Error: { "success": false, "message": "...", "errors": [...] }
    """
    @app.exception_handler(TechluraException)
    async def techlura_exception_handler(request: Request, exc: TechluraException):
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "success": False,
                "message": exc.message,
                "errors": exc.errors
            }
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        errors = []
        for error in exc.errors():
            loc = " -> ".join([str(x) for x in error.get("loc", [])])
            msg = error.get("msg", "Invalid value")
            errors.append({"field": loc, "message": msg})
            
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "success": False,
                "message": "Request validation failed",
                "errors": errors
            }
        )

    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        # Structured logging of backend errors
        import logging
        logger = logging.getLogger("fastapi")
        logger.error(f"Unhandled server error: {str(exc)}", exc_info=True)
        
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "success": False,
                "message": "An unexpected internal server error occurred.",
                "errors": []
            }
        )
