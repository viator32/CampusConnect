package com.clubhub.entity.dto;

import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.ToString;

@Data
@NoArgsConstructor
public class RegisterDTO {
	private String email;
	private String username;
	@ToString.Exclude
	private String password;
	@ToString.Exclude
	private String invitationCode;
}
