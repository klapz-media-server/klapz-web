import { gql } from '@apollo/client';
import { EDITABLE_EPISODE, EDITABLE_MOVIE, EDITABLE_SHOW } from './fragments.js';
import { LIBRARY_ANALYSIS_FIELDS, SERVER_SETTING_FIELDS } from './queries.js';

export const MARK_WATCHED = gql`
  mutation MarkWatched($id: ID!) {
    markWatched(id: $id) {
      isWatched
      offsetMs
      viewCount
      lastViewedAt
    }
  }
`;

export const MARK_UNWATCHED = gql`
  mutation MarkUnwatched($id: ID!) {
    markUnwatched(id: $id) {
      isWatched
      offsetMs
      viewCount
      lastViewedAt
    }
  }
`;

export const START_STREAM = gql`
  mutation StartStream($input: StartStreamInput!) {
    startStream(input: $input) {
      stream {
        delivery
        protocol
        videoDecision
        audioDecision
        url
        subtitlesUrl
        subtitleFormat
        subtitleDecision
        subtitleFiles {
          track
          url
          format
          decision
        }
        videoBitrate
        audioBitrate
        width
        height
        markers {
          nodes {
            id
            kind
            startMs
            endMs
            final
          }
        }
      }
      session {
        id
        key
        playbackId
        expiresAt
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const STOP_STREAM = gql`
  mutation StopStream($input: StopStreamInput!) {
    stopStream(input: $input) {
      stopped
    }
  }
`;

export const REPORT_PLAYBACK = gql`
  mutation ReportPlayback($input: ReportPlaybackInput!) {
    reportPlayback(input: $input)
  }
`;

export const REPORT_VIEWING = gql`
  mutation ReportViewing($input: ReportViewingInput!) {
    reportViewing(input: $input) {
      outcome
      state {
        isWatched
        offsetMs
        viewCount
        lastViewedAt
      }
    }
  }
`;

// ---- administration (owners only)

const ACCOUNT_ERRORS = `
  userErrors {
    field
    code
    message
  }
`;

/** What the admin page shows of a user, so a mutation's answer updates its card in place. */
const ADMIN_USER = `
  id
  username
  email
  role
  builtIn
  active
  hasPassword
  createdAt
`;

export const CREATE_USER = gql`
  mutation CreateUser($input: CreateUserInput!) {
    createUser(input: $input) {
      user {
        ${ADMIN_USER}
      }
      ${ACCOUNT_ERRORS}
    }
  }
`;

export const DELETE_USER = gql`
  mutation DeleteUser($input: UserInput!) {
    deleteUser(input: $input) {
      deleted
      ${ACCOUNT_ERRORS}
    }
  }
`;

export const SET_USER_ROLE = gql`
  mutation SetUserRole($input: SetUserRoleInput!) {
    setUserRole(input: $input) {
      user {
        ${ADMIN_USER}
      }
      ${ACCOUNT_ERRORS}
    }
  }
`;

export const SET_LIBRARY_PERMISSION = gql`
  mutation SetLibraryPermission($input: SetLibraryPermissionInput!) {
    setLibraryPermission(input: $input)
  }
`;

export const REMOVE_LIBRARY_PERMISSION = gql`
  mutation RemoveLibraryPermission($userId: ID!, $libraryId: ID!) {
    removeLibraryPermission(userId: $userId, libraryId: $libraryId)
  }
`;

export const CONNECT_PLEX = gql`
  mutation ConnectPlex($userId: ID!) {
    connectExtension(userId: $userId, extension: PLEX) {
      userExtension {
        externalId
        enabled
      }
    }
  }
`;

export const DISABLE_PLEX = gql`
  mutation DisablePlex($userId: ID!) {
    disableExtension(userId: $userId, extension: PLEX)
  }
`;

export const PAIR_PLEX = gql`
  mutation PairPlex($input: PairExtensionInput!) {
    pairExtension(input: $input) {
      accountName
      connectionUri
      publishedAt
    }
  }
`;

export const UNPAIR_PLEX = gql`
  mutation UnpairPlex($userId: ID!) {
    unpairExtension(userId: $userId, extension: PLEX)
  }
`;

export const MOVE_PLEX = gql`
  mutation MovePlex($input: MoveExtensionInput!) {
    moveExtension(input: $input) {
      accountName
      connectionUri
      publishedAt
    }
  }
`;

// ---- accounts: open to anyone; the session comes back as an HttpOnly cookie

export const SIGN_UP = gql`
  mutation SignUp($input: SignUpInput!) {
    signUp(input: $input) {
      created
      userErrors {
        field
        code
      }
    }
  }
`;

export const SIGN_IN = gql`
  mutation SignIn($input: SignInInput!) {
    signIn(input: $input) {
      user {
        id
        username
      }
      userErrors {
        field
        code
      }
    }
  }
`;

export const SIGN_OUT = gql`
  mutation SignOut {
    signOut
  }
`;

export const ACTIVATE_USER = gql`
  mutation ActivateUser($input: UserInput!) {
    activateUser(input: $input) {
      user {
        ${ADMIN_USER}
      }
      ${ACCOUNT_ERRORS}
    }
  }
`;

export const DEACTIVATE_USER = gql`
  mutation DeactivateUser($input: UserInput!) {
    deactivateUser(input: $input) {
      user {
        ${ADMIN_USER}
      }
      ${ACCOUNT_ERRORS}
    }
  }
`;

const EDIT_ERRORS = `
  userErrors {
    field
    code
  }
`;

export const UPDATE_MOVIE = gql`
  ${EDITABLE_MOVIE}
  mutation UpdateMovie($input: UpdateMovieInput!) {
    updateMovie(input: $input) {
      movie {
        ...EditableMovie
      }
      ${EDIT_ERRORS}
    }
  }
`;

export const UPDATE_SHOW = gql`
  ${EDITABLE_SHOW}
  mutation UpdateShow($input: UpdateShowInput!) {
    updateShow(input: $input) {
      show {
        ...EditableShow
      }
      ${EDIT_ERRORS}
    }
  }
`;

export const UPDATE_EPISODE = gql`
  ${EDITABLE_EPISODE}
  mutation UpdateEpisode($input: UpdateEpisodeInput!) {
    updateEpisode(input: $input) {
      episode {
        ...EditableEpisode
      }
      ${EDIT_ERRORS}
    }
  }
`;

/** What the library editor shows and the cache needs to update every list of libraries. */
const LIBRARY_SETTINGS_FIELDS = `
  id
  title
  kind
  language {
    tag
    language
    script
    region
    name
    nativeName
  }
  hidden
  scanning
  roots {
    id
    path
  }
`;

const LIBRARY_ERRORS = `
  userErrors {
    field
    code
  }
`;

export const CREATE_LIBRARY = gql`
  mutation CreateLibrary($input: CreateLibraryInput!) {
    createLibrary(input: $input) {
      library {
        ${LIBRARY_SETTINGS_FIELDS}
      }
      ${LIBRARY_ERRORS}
    }
  }
`;

export const UPDATE_LIBRARY = gql`
  mutation UpdateLibrary($input: UpdateLibraryInput!) {
    updateLibrary(input: $input) {
      library {
        ${LIBRARY_SETTINGS_FIELDS}
      }
      ${LIBRARY_ERRORS}
    }
  }
`;

export const DELETE_LIBRARY = gql`
  mutation DeleteLibrary($input: DeleteLibraryInput!) {
    deleteLibrary(input: $input) {
      deletedLibraryId
      ${LIBRARY_ERRORS}
    }
  }
`;

export const SCAN_LIBRARY = gql`
  mutation ScanLibrary($input: ScanLibraryInput!) {
    scanLibrary(input: $input) {
      library {
        id
        scanning
        scannedAt
        scanFailure
      }
      ${LIBRARY_ERRORS}
    }
  }
`;

export const CANCEL_LIBRARY_SCAN = gql`
  mutation CancelLibraryScan($input: CancelLibraryScanInput!) {
    cancelLibraryScan(input: $input) {
      cancelled
      ${LIBRARY_ERRORS}
    }
  }
`;

export const CONNECT_JELLYFIN = gql`
  mutation ConnectJellyfin($userId: ID!) {
    connectExtension(userId: $userId, extension: JELLYFIN) {
      userExtension {
        extension
        externalId
        enabled
      }
    }
  }
`;

export const DISABLE_JELLYFIN = gql`
  mutation DisableJellyfin($userId: ID!) {
    disableExtension(userId: $userId, extension: JELLYFIN)
  }
`;

export const FORGET_JELLYFIN_DEVICE = gql`
  mutation ForgetJellyfinDevice($userId: ID!, $deviceId: String!) {
    forgetExtensionDevice(userId: $userId, extension: JELLYFIN, deviceId: $deviceId)
  }
`;

export const CONNECT_MCP = gql`
  mutation ConnectMcp($userId: ID!) {
    connectExtension(userId: $userId, extension: MCP) {
      userExtension {
        extension
        enabled
      }
    }
  }
`;

export const DISABLE_MCP = gql`
  mutation DisableMcp($userId: ID!) {
    disableExtension(userId: $userId, extension: MCP)
  }
`;

/** Revokes one of a user's MCP clients, a personal token or an OAuth grant: it opens nothing more. */
export const REVOKE_MCP_CLIENT = gql`
  mutation RevokeMcpClient($userId: ID!, $deviceId: String!) {
    forgetExtensionDevice(userId: $userId, extension: MCP, deviceId: $deviceId)
  }
`;

/** A personal token for one of the caller's MCP clients: `token` comes back this once only. */
export const CREATE_MCP_TOKEN = gql`
  mutation CreateMcpToken($input: CreateMcpTokenInput!) {
    createMcpToken(input: $input) {
      token
      device {
        deviceId
        deviceName
        client
        clientVersion
        createdAt
        signedInAt
        lastUsedAt
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`;

/** The page asking the user answers an MCP client's OAuth request: where to send the browser. */
export const APPROVE_MCP_CLIENT = gql`
  mutation ApproveMcpClient($input: AnswerMcpClientInput!) {
    approveMcpClient(input: $input) {
      redirectTo
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const DECLINE_MCP_CLIENT = gql`
  mutation DeclineMcpClient($input: AnswerMcpClientInput!) {
    declineMcpClient(input: $input) {
      redirectTo
      userErrors {
        field
        message
        code
      }
    }
  }
`;

export const SET_PASSWORD = gql`
  mutation SetPassword($input: SetPasswordInput!) {
    setPassword(input: $input) {
      user {
        id
        hasPassword
      }
      userErrors {
        field
        code
      }
    }
  }
`;

export const SIGN_IN_WITH_TICKET = gql`
  mutation SignInWithTicket($input: SignInWithTicketInput!) {
    signInWithTicket(input: $input) {
      user {
        id
      }
      userErrors {
        field
        code
      }
    }
  }
`;

export const UPDATE_SERVER_SETTINGS = gql`
  mutation UpdateServerSettings($input: UpdateServerSettingsInput!) {
    updateServerSettings(input: $input) {
      settings {
        ${SERVER_SETTING_FIELDS}
      }
      userErrors {
        field
        code
        message
      }
    }
  }
`;

/**
 * The library comes back whole, settings and analysis: a task turned on or off changes how
 * many of its files are complete.
 */
export const UPDATE_LIBRARY_SETTINGS = gql`
  mutation UpdateLibrarySettings($input: UpdateLibrarySettingsInput!, $namespace: String) {
    updateLibrarySettings(input: $input) {
      library {
        ${LIBRARY_ANALYSIS_FIELDS}
      }
      userErrors {
        field
        code
        message
      }
    }
  }
`;

/** Work on the files of a library, a film, an episode, a season or a series, ahead of the queue. */
export const RUN_MEDIA_TASKS = gql`
  mutation RunMediaTasks($input: RunMediaTasksInput!) {
    runMediaTasks(input: $input) {
      queuedFileCount
      userErrors {
        field
        code
      }
    }
  }
`;
