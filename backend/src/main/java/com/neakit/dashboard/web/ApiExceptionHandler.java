package com.neakit.dashboard.web;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import com.neakit.dashboard.platform.PlatformException;
import com.neakit.dashboard.service.ApiException;
import com.neakit.dashboard.web.Dtos.ErrorDto;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorDto> api(ApiException e) {
        return ResponseEntity.status(e.status()).body(new ErrorDto(e.getMessage()));
    }

    @ExceptionHandler(PlatformException.class)
    public ResponseEntity<ErrorDto> platform(PlatformException e) {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(new ErrorDto(e.getMessage()));
    }

    @ExceptionHandler({
        org.springframework.http.converter.HttpMessageNotReadableException.class,
        org.springframework.web.multipart.support.MissingServletRequestPartException.class
    })
    public ResponseEntity<ErrorDto> malformed(Exception e) {
        return ResponseEntity.badRequest().body(new ErrorDto("The upload request was incomplete or malformed."));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorDto> tooLarge(MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE)
                .body(new ErrorDto("The video is larger than the 4 GB upload limit."));
    }
}
