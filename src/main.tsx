import { createRoot } from 'react-dom/client'
import { IntlProvider } from 'react-intl'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router-dom'
import { combineReducers, legacy_createStore as createStore } from 'redux'
import { fetchReducer } from 'ruse-fetch'
import App from 'src/routes'
import messages from 'src/locales/en.json'
import basename from 'src/util/basename'
import 'src/styles/index.sass'

// ruse-fetch keeps its cache on Redux, under the `useFetch` key
const store = createStore(combineReducers({ useFetch: fetchReducer }))

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <IntlProvider locale="en" messages={messages}>
      <BrowserRouter basename={basename}>
        <App />
      </BrowserRouter>
    </IntlProvider>
  </Provider>
)
