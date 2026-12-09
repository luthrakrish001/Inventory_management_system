
export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Legacy HTML URL compatibility */}
              <Route path="/index.html" element={<Navigate to="/" replace />} />
              <Route path="/login.html" element={<Navigate to="/login" replace />} />
              <Route path="/signup.html" element={<Navigate to="/signup" replace />} />
              <Route path="/dashboard.html" element={<Navigate to="/dashboard" replace />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
