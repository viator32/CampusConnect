package com.clubhub.entity.dto;

/** Status of the authenticated viewer only. No attendee list or directory metadata. */
public record EventAttendanceDTO(boolean joined, boolean waitlisted, Integer waitlistPosition) {

	public static final EventAttendanceDTO CONFIRMED = new EventAttendanceDTO(true, false, null);
	public static final EventAttendanceDTO NOT_REGISTERED = new EventAttendanceDTO(false, false, null);

	public static EventAttendanceDTO waiting(int position) {
		return new EventAttendanceDTO(false, true, position);
	}
}
