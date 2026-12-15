export const environment = {
  production: false,
  // TODO: add your ArcGIS API key here (https://developers.arcgis.com/)
  arcgisApiKey: '',

  /**
   * ArcGIS Online FeatureLayer URLs.
   * Leave a URL empty ('') to use the local MOCK data for that layer
   * (see src/app/services/mock-data.ts).
   * Example: 'https://services.arcgis.com/<orgId>/arcgis/rest/services/Localuri_Montane/FeatureServer/0'
   */
  layers: {
    localuriUrl: '',
    zoneUrl: '',
    traseeUrl: '',
  },

  /** Base URL of the Flask REST API. */
  apiUrl: 'http://localhost:5000/api',

  /**
   * true  -> requests to `apiUrl` are answered locally by `mockApiInterceptor` (localStorage).
   * false -> requests go to the real Flask backend.
   */
  useMockApi: true,
};
