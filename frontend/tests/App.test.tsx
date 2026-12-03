import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/routes/AppRoutes.tsx';
import { createApiClient, getAuthToken, setAuthToken } from '../src/services/apiClient.ts';

describe('foundation routes', () => {
  it('renders the Arabic landing page with the tagline', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /صوتك أمانة،\s*وخصوصيتك حق\./,
    );
    expect(screen.getByText('صوتك أمانة، وخصوصيتك حق.')).toBeInTheDocument();
  });

  it('renders the not-found page for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/missing']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('الصفحة غير موجودة');
  });
});

describe('apiClient', () => {
  it('attaches the in-memory bearer token and uses an explicit adapter', async () => {
    setAuthToken('test-token');
    const client = createApiClient({
      baseURL: 'http://api.test/api',
      adapter: async (config) => ({
        data: { success: true, data: { auth: config.headers.get('Authorization') } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }),
    });
    const res = await client.get('/health');
    expect(res.data.data.auth).toBe('Bearer test-token');
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });
});
