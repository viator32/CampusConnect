package com.clubhub.resource;

import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.HeaderParam;

import com.clubhub.entity.dto.ActionResponseDTO;
import com.clubhub.entity.dto.AuthRequestDTO;
import com.clubhub.entity.dto.AuthResponseDTO;
import com.clubhub.entity.dto.RegisterDTO;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.UnauthorizedException;
import com.clubhub.service.AuthService;
import com.clubhub.service.AuthThrottle;
import com.clubhub.service.SignupService;
import com.clubhub.service.UserService;

@RequestScoped
public class AuthResourceImpl implements AuthResource {

	@Inject
	UserService userService;
	@Inject
	AuthService authService;
	@Inject
	SignupService signupService;
	@Inject
	AuthThrottle throttle;

	@Override
	public AuthResponseDTO register(RegisterDTO register) {
		var user = throttle.execute(AuthThrottle.Action.SIGNUP, register == null ? null : register.getEmail(),
				() -> signupService.createAccount(register));
		return new AuthResponseDTO(authService.createToken(user.getId()));
	}

	@Override
	public AuthResponseDTO login(AuthRequestDTO request) {
		String email = request == null ? null : request.getEmail();
		String password = request == null ? null : request.getPassword();
		var user = throttle.execute(AuthThrottle.Action.LOGIN, email, () -> {
			if (email == null || email.isEmpty() || email.length() > 254 || password == null || password.length() > 4096) {
				throw new UnauthorizedException(ErrorPayload.builder()
						.errorCode(ClubHubErrorCode.INVALID_CREDENTIALS)
						.title("Invalid credentials")
						.details("Email or password is incorrect.")
						.build());
			}
			return userService.authenticate(email, password);
		});
		return new AuthResponseDTO(authService.createToken(user.getId()));
	}

	@Override
	public AuthResponseDTO refresh(@HeaderParam("Authorization") String authorization, AuthResponseDTO tokenDto) {
		String token = tokenDto != null ? tokenDto.getToken() : null;
		if (token == null && authorization != null && authorization.startsWith("Bearer ")) {
			token = authorization.substring("Bearer ".length());
		}
		if (token != null && token.startsWith("Bearer ")) {
			token = token.substring("Bearer ".length());
		}
		String newToken = authService.refreshToken(token);
		if (newToken == null) {
			throw new UnauthorizedException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.INVALID_TOKEN)
					.title("Invalid token")
					.details("Token could not be refreshed.")
					.build());
		}
		return new AuthResponseDTO(newToken);
	}

	@Override
	public ActionResponseDTO logout(@HeaderParam("Authorization") String authorization, AuthResponseDTO tokenDto) {
		String token = tokenDto != null ? tokenDto.getToken() : null;
		if (token == null && authorization != null && authorization.startsWith("Bearer ")) {
			token = authorization.substring("Bearer ".length());
		}
		if (token != null && token.startsWith("Bearer ")) {
			token = token.substring("Bearer ".length());
		}
		boolean success = authService.logout(token);
		if (!success) {
			throw new UnauthorizedException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.INVALID_TOKEN)
					.title("Invalid token")
					.details("Token could not be invalidated.")
					.build());
		}
		return new ActionResponseDTO(true, "Logged out");
	}
}
