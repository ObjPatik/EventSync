package com.citu.eventsync.security;

import com.citu.eventsync.model.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

@Getter
public class UserPrincipal implements UserDetails {

    private final Integer userId;
    private final String email;
    private final String name;
    private final String role;
    private final String password;
    private final Collection<? extends GrantedAuthority> authorities;

    public UserPrincipal(Integer userId, String email, String name, String role, String password) {
        this.userId = userId;
        this.email = email;
        this.name = name;
        this.role = role != null ? role.toLowerCase() : "attendee";
        this.password = password;
        this.authorities = List.of(new SimpleGrantedAuthority("ROLE_" + this.role.toUpperCase()));
    }

    public static UserPrincipal fromUser(User user) {
        return new UserPrincipal(
                user.getUserId(),
                user.getEmail(),
                user.getName(),
                user.getRole(),
                user.getPasswordHash()
        );
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return true;
    }
}
