export const environment = {
  production: false,
  // TODO: add your ArcGIS API key here (https://developers.arcgis.com/)
  arcgisApiKey: 'AAPTarKZFqs5pVEOM4S4br8iP9g..Yh2hlBQOxRMoInhZo8eSounjLxsXXOhne0NVceFTvVQuguiqkbT7AHhaXW0du7DDObb6OYUUeKUrsAnPHl1pu77vwYnB4zSMocK28-SPxm96hsILm5izkVyFKJUzGdBKdKsUhm1a-rg4O7ngZr4CP7gtdwWvOrbdEd6MBU_daXsLRx9PT4E7OnIPTiISUDqffA9ex5tN_rHU3iNafPR8-3Lz5ty85Uyq4-xwbrQyNoLJz3mmTCBVhNR4PCdXisTC0Qw-CuwN3BsMQTV3g2U.AT1_jll8YIfZ',

  /**
   * ArcGIS Online FeatureLayer URLs.
   * Leave a URL empty ('') to use the local MOCK data for that layer
   * (see src/app/services/mock-data.ts).
   * Example: 'https://services.arcgis.com/<orgId>/arcgis/rest/services/Localuri_Montane/FeatureServer/0'
   */
  layers: {
    localuriUrl: 'https://services9.arcgis.com/uz9NXR5htfrPKwHg/arcgis/rest/services/Localuri_Montane/FeatureServer/0',
    zoneUrl: 'https://services9.arcgis.com/uz9NXR5htfrPKwHg/arcgis/rest/services/Zone_Montane/FeatureServer/0',
    traseeUrl: 'https://services9.arcgis.com/uz9NXR5htfrPKwHg/arcgis/rest/services/Trasee_Montane/FeatureServer/0',
  },

  /** Base URL of the Flask REST API. */
  apiUrl: 'http://localhost:5001/api',

  /**
   * true  -> requests to `apiUrl` are answered locally by `mockApiInterceptor` (localStorage).
   * false -> requests go to the real Flask backend.
   */
  useMockApi: false,
};
