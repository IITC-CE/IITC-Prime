// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Android classes that @nativescript/types lacks; only the members the app uses.
// Inside com.google.android the name `android` means that package, hence `globalAndroid`

declare namespace androidx.activity {
  class SystemBarStyle extends java.lang.Object {
    static dark(scrim: number): SystemBarStyle;
  }

  class EdgeToEdge extends java.lang.Object {
    static enable(
      activity: ComponentActivity,
      statusBarStyle: SystemBarStyle,
      navigationBarStyle: SystemBarStyle
    ): void;
  }
}

declare namespace androidx.webkit {
  class WebViewFeature extends java.lang.Object {
    static DOCUMENT_START_SCRIPT: string;
    static isFeatureSupported(feature: string): boolean;
  }
}

declare namespace android.view.textclassifier {
  class TextClassifier extends java.lang.Object {
    static TYPE_URL: string;
  }
}

declare namespace com.google.android.material.search {
  class SearchBar extends androidx.appcompat.widget.Toolbar {
    constructor(context: globalAndroid.content.Context);
    clearText(): void;
    setHint(hint: string): void;
  }

  class SearchView extends globalAndroid.widget.FrameLayout {
    constructor(context: globalAndroid.content.Context);
    addTransitionListener(listener: SearchView.TransitionListener): void;
    clearText(): void;
    getEditText(): globalAndroid.widget.EditText;
    getToolbar(): androidx.appcompat.widget.Toolbar;
    hide(): void;
    isShowing(): boolean;
    setAnimatedNavigationIcon(animated: boolean): void;
    setHint(hint: string): void;
    setStatusBarSpacerEnabled(enabled: boolean): void;
    setupWithSearchBar(searchBar: SearchBar): void;
    setVisible(visible: boolean): void;
  }

  namespace SearchView {
    class TransitionListener extends java.lang.Object {
      constructor(implementation: {
        onStateChanged(
          searchView: SearchView,
          previousState: TransitionState,
          newState: TransitionState
        ): void;
      });
    }

    class TransitionState extends java.lang.Enum<TransitionState> {
      static HIDING: TransitionState;
      static HIDDEN: TransitionState;
      static SHOWING: TransitionState;
      static SHOWN: TransitionState;
    }
  }
}
