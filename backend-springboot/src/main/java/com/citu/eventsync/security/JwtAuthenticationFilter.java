package com.citu.eventsync.security;

import com.citu.eventsync.model.User;
import com.citu.eventsync.repository.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

@Slf4j
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7).trim();
            if (!token.isEmpty() && SecurityContextHolder.getContext().getAuthentication() == null) {
                try {
                    Claims claims = jwtUtil.parseAndValidate(token);
                    Number userIdNum = claims.get("userId", Number.class);
                    if (userIdNum != null) {
                        Optional<User> userOpt = userRepository.findById(userIdNum.intValue());
                        if (userOpt.isPresent()) {
                            UserPrincipal principal = UserPrincipal.fromUser(userOpt.get());
                            UsernamePasswordAuthenticationToken auth =
                                    new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
                            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                            SecurityContextHolder.getContext().setAuthentication(auth);
                        }
                    }
                } catch (JwtException | IllegalArgumentException ex) {
                    log.debug("Rejected JWT on {}: {}", request.getRequestURI(), ex.getMessage());
                    request.setAttribute("jwt_error", "Session token is invalid or expired. Please log in again.");
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
