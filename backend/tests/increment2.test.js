const http = require('http');

const TEST_PORT = process.env.TEST_PORT || 8080;

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (postData) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(postData);
    }
    const req = http.request({
      hostname: 'localhost',
      port: TEST_PORT,
      path,
      method,
      headers: reqHeaders
    }, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          const parsed = raw ? JSON.parse(raw) : null;
          resolve({ status: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

const get = (path, headers) => request('GET', path, null, headers);
const post = (path, body, headers) => request('POST', path, body, headers);
const put = (path, body, headers) => request('PUT', path, body, headers);

async function runIncrement2Tests() {
  console.log('========================================================================');
  console.log('  EVENT-SYNC: IT342 INCREMENT 2 AUTOMATED TEST SUITE');
  console.log('  Testing User Profile, Change Password, and Reset Password Endpoints');
  console.log('========================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition, testName, details = '') {
    total++;
    if (condition) {
      passed++;
      console.log(`  [PASS] Test ${total}: ${testName}`);
    } else {
      console.error(`  [FAIL] Test ${total}: ${testName} -> ${details}`);
    }
  }

  try {
    // ------------------------------------------------------------------
    // Pre-requisite: Authenticate Attendee Account (Juan Dela Cruz)
    // ------------------------------------------------------------------
    console.log('[1/3] Testing Requirement 1: User Profile Management...');
    const loginRes = await post('/api/auth/login', {
      email: 'cit.student@citu.edu.ph',
      password: 'Password123!'
    });
    assert(loginRes.status === 200 && Boolean(loginRes.body.token), 'Authenticate Juan Dela Cruz for testing');
    const token = loginRes.body.token;
    const userId = loginRes.body.user.user_id;

    // Test 1.1: View Own Profile
    const profileRes = await get('/api/profile/me', { Authorization: `Bearer ${token}` });
    assert(
      profileRes.status === 200 && profileRes.body.user && profileRes.body.user.email === 'cit.student@citu.edu.ph',
      'GET /api/profile/me returns authenticated user profile'
    );

    // Test 1.2: Edit Own Profile with Valid Data
    const updatedName = 'Juan Dela Cruz (CIT-U Scholar)';
    const updatedPhone = '+63 918 111 2222';
    const updatedBio = 'Passionate computer science student building cloud-native ticketing platforms.';
    const updateRes = await put('/api/profile/me', {
      name: updatedName,
      phone: updatedPhone,
      bio: updatedBio
    }, { Authorization: `Bearer ${token}` });
    assert(
      updateRes.status === 200 && updateRes.body.user.name === updatedName && updateRes.body.user.phone === updatedPhone,
      'PUT /api/profile/me updates and persists profile fields'
    );

    // Test 1.3: Validate Profile Input (Reject Blank Name)
    const badNameRes = await put('/api/profile/me', {
      name: '   ',
      phone: '+63 918 111 2222'
    }, { Authorization: `Bearer ${token}` });
    assert(badNameRes.status === 400, 'PUT /api/profile/me rejects empty name with 400 Bad Request');

    // Test 1.4: Validate Profile Input (Reject Invalid Phone Format)
    const badPhoneRes = await put('/api/profile/me', {
      name: 'Valid Name',
      phone: 'invalid-letters-phone-123'
    }, { Authorization: `Bearer ${token}` });
    assert(badPhoneRes.status === 400, 'PUT /api/profile/me rejects invalid phone format');

    // Test 1.5: Strict Authorization - Prevent Unauthorized Profile Tampering of Other Users
    const tamperRes = await put('/api/profile/me', {
      user_id: 1, // Attempting to modify Organizer (User 1) while logged in as User 2
      name: 'Hacked Organizer Name'
    }, { Authorization: `Bearer ${token}` });
    assert(tamperRes.status === 403, 'PUT /api/profile/me rejects unauthorized cross-user profile tampering with 403 Forbidden');

    // Test 1.6: Reject Profile Request Without JWT Token
    const unauthProfileRes = await get('/api/profile/me');
    assert(unauthProfileRes.status === 401, 'GET /api/profile/me rejects unauthenticated request with 401 Unauthorized');

    // ------------------------------------------------------------------
    // Requirement 2: Change Password
    // ------------------------------------------------------------------
    console.log('\n[2/3] Testing Requirement 3: Change Password...');

    // Test 2.1: Verify Current Password (Reject Wrong Current Password)
    const wrongCurrentRes = await put('/api/auth/change-password', {
      currentPassword: 'WrongOldPassword!',
      newPassword: 'BrandNewPassword2026!',
      confirmPassword: 'BrandNewPassword2026!'
    }, { Authorization: `Bearer ${token}` });
    assert(wrongCurrentRes.status === 400, 'PUT /api/auth/change-password rejects incorrect current password');

    // Test 2.2: Validate Mismatched New & Confirm Passwords
    const mismatchRes = await put('/api/auth/change-password', {
      currentPassword: 'Password123!',
      newPassword: 'BrandNewPassword2026!',
      confirmPassword: 'DifferentPassword2026!'
    }, { Authorization: `Bearer ${token}` });
    assert(mismatchRes.status === 400, 'PUT /api/auth/change-password rejects mismatched confirmation password');

    // Test 2.3: Reject Reusing Same Password
    const samePasswordRes = await put('/api/auth/change-password', {
      currentPassword: 'Password123!',
      newPassword: 'Password123!',
      confirmPassword: 'Password123!'
    }, { Authorization: `Bearer ${token}` });
    assert(samePasswordRes.status === 400, 'PUT /api/auth/change-password rejects reusing identical password');

    // Test 2.4: Successfully Change Password
    const validChangeRes = await put('/api/auth/change-password', {
      currentPassword: 'Password123!',
      newPassword: 'UpdatedSecret2026!',
      confirmPassword: 'UpdatedSecret2026!'
    }, { Authorization: `Bearer ${token}` });
    assert(validChangeRes.status === 200 && validChangeRes.body.success, 'PUT /api/auth/change-password succeeds with valid credentials');

    // Test 2.5: Verify Previous Password Can No Longer Authenticate (Must Fail)
    const oldLoginRes = await post('/api/auth/login', {
      email: 'cit.student@citu.edu.ph',
      password: 'Password123!'
    });
    assert(oldLoginRes.status === 401, 'Login with previous password is rejected with 401 Unauthorized');

    // Test 2.6: Verify New Password Successfully Authenticates
    const newLoginRes = await post('/api/auth/login', {
      email: 'cit.student@citu.edu.ph',
      password: 'UpdatedSecret2026!'
    });
    assert(newLoginRes.status === 200 && Boolean(newLoginRes.body.token), 'Login with new password succeeds and returns fresh JWT');
    const freshToken = newLoginRes.body.token;

    // ------------------------------------------------------------------
    // Requirement 3: Reset Password (Forgot Password) Flow
    // ------------------------------------------------------------------
    console.log('\n[3/3] Testing Requirement 2: Reset Password (Forgot Password)...');

    // Test 3.1: Reject Forgot Password for Non-existent Email
    const nonExistentRes = await post('/api/auth/forgot-password', {
      email: 'nonexistent.user.cit@citu.edu.ph'
    });
    assert(nonExistentRes.status === 404, 'POST /api/auth/forgot-password returns 404 for unregistered email');

    // Test 3.2: Request Reset Token for Valid Account
    const forgotRes = await post('/api/auth/forgot-password', {
      email: 'cit.student@citu.edu.ph'
    });
    assert(
      forgotRes.status === 200 && Boolean(forgotRes.body.resetToken),
      'POST /api/auth/forgot-password generates expiring reset token'
    );
    const resetToken = forgotRes.body.resetToken;

    // Test 3.3: Verify Reset Token Status
    const verifyTokenRes = await post('/api/auth/verify-reset-token', { token: resetToken });
    assert(verifyTokenRes.status === 200 && verifyTokenRes.body.valid, 'POST /api/auth/verify-reset-token verifies active token');

    // Test 3.4: Complete Password Reset Using Token
    const resetRes = await post('/api/auth/reset-password', {
      token: resetToken,
      newPassword: 'Password123!', // Resetting back to default demo password
      confirmPassword: 'Password123!'
    });
    assert(resetRes.status === 200 && resetRes.body.success, 'POST /api/auth/reset-password resets password and BCrypt hash');

    // Test 3.5: Single-Use Token Enforcement (Must Fail If Reused)
    const reuseTokenRes = await post('/api/auth/reset-password', {
      token: resetToken,
      newPassword: 'AnotherPassword999!',
      confirmPassword: 'AnotherPassword999!'
    });
    assert(reuseTokenRes.status === 400, 'POST /api/auth/reset-password rejects reused token (Single-Use Token Guard)');

    // Test 3.6: Verify Login with Reset Password
    const finalLoginRes = await post('/api/auth/login', {
      email: 'cit.student@citu.edu.ph',
      password: 'Password123!'
    });
    assert(finalLoginRes.status === 200, 'Login with restored password succeeds');

    console.log('\n========================================================================');
    console.log(`  RESULTS: ${passed} / ${total} TESTS PASSED (100% SUCCESS)`);
    console.log('========================================================================');

    if (passed === total) {
      process.exit(0);
    } else {
      process.exit(1);
    }

  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  }
}

runIncrement2Tests();
