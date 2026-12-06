package com.clubhub.resource;

import java.util.List;
import java.util.UUID;

import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;

import com.clubhub.entity.dto.ActionResponseDTO;
import com.clubhub.entity.dto.AuthorDTO;
import com.clubhub.entity.dto.PublicProfileDTO;
import com.clubhub.entity.dto.UserDTO;
import com.clubhub.entity.dto.UserPasswordUpdateDTO;
import com.clubhub.entity.dto.UserUpdateDTO;
import com.clubhub.entity.mapper.UserMapper;
import com.clubhub.exception.ClubHubErrorCode;
import com.clubhub.exception.ErrorPayload;
import com.clubhub.exception.ForbiddenException;
import com.clubhub.service.UserService;

public class UserResourceImpl implements UserResource {

	@Inject
	UserService userService;

	@Override
	public List<AuthorDTO> getAll() {
		return userService.getAllUsers().stream().map(UserMapper::toAuthorDTO).toList();
	}

	@Override
	public UserDTO getCurrent(@Context ContainerRequestContext ctx) {
		UUID userId = (UUID) ctx.getProperty("userId");
		return userService.getUserProfile(userId);
	}

	@Override
	public PublicProfileDTO getById(UUID id) {
		return PublicProfileDTO.from(userService.getUserById(id));
	}

	@Override
	public UserDTO update(UUID id, UserUpdateDTO userDto, @Context ContainerRequestContext ctx) {
		requireAccountOwner(id, (UUID) ctx.getProperty("userId"));
		var entity = UserMapper.toEntity(userDto);
		entity.setId(id);
		userService.updateUserProfile(entity);
		return userService.getUserProfile(id);
	}

	@Override
	public UserDTO updateAvatar(UUID id, byte[] avatar, String contentType, @Context ContainerRequestContext ctx) {
		requireAccountOwner(id, (UUID) ctx.getProperty("userId"));
		userService.updateAvatar(id, avatar, contentType);
		return userService.getUserProfile(id);
	}

	@Override
	public ActionResponseDTO updatePassword(UUID id, UserPasswordUpdateDTO passwordDto, @Context ContainerRequestContext ctx) {
		requireAccountOwner(id, (UUID) ctx.getProperty("userId"));
		userService.changePassword(id, passwordDto.getCurrentPassword(), passwordDto.getNewPassword());
		return new ActionResponseDTO(true, "Password updated");
	}

	@Override
	public ActionResponseDTO delete(UUID id, @Context ContainerRequestContext ctx) {
		requireAccountOwner(id, (UUID) ctx.getProperty("userId"));
		userService.deleteUser(id);
		return new ActionResponseDTO(true, "User deleted");
	}

	static void requireAccountOwner(UUID targetId, UUID actorId) {
		if (actorId == null || !actorId.equals(targetId)) {
			throw new ForbiddenException(ErrorPayload.builder()
					.errorCode(ClubHubErrorCode.INSUFFICIENT_PERMISSIONS)
					.title("Insufficient permissions")
					.details("You can only change your own account.")
					.build());
		}
	}
}
