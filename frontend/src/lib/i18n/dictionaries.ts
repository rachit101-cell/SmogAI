export type Language = "en" | "hi";

export interface Dictionary {
  appName: string;
  tagline: string;
  skipToContent: string;
  demoModeBadge: string;
  liveModeBadge: string;
  staleDataBadge: string;
  nav: {
    home: string;
    dashboard: string;
    routine: string;
    healthyHome: string;
    impact: string;
    community: string;
    assistant: string;
    settings: string;
  };
  common: {
    selectCity: string;
    searchCityPlaceholder: string;
    loading: string;
    retry: string;
    save: string;
    cancel: string;
    delete: string;
    confirm: string;
    close: string;
    unavailable: string;
    offlineDemoNote: string;
    liveModeNote: string;
    language: string;
    english: string;
    hindi: string;
    privacyNote: string;
    startJourney: string;
    tryDemoCity: string;
    noCitySelected: string;
    errorGeneric: string;
    rateLimited: string;
    sessionExpired: string;
    recoverSession: string;
  };
  aqi: {
    standardLabel: string;
    good: string;
    moderate: string;
    usg: string;
    unhealthy: string;
    veryUnhealthy: string;
    hazardous: string;
    pm25: string;
    pm10: string;
    modelledDisclaimer: string;
    severeAdvisory: string;
    chartView: string;
    tableView: string;
  };
  safety: {
    noDiagnosis: string;
    urgentMedical: string;
    ruleBasedFallback: string;
  };
}

export const en: Dictionary = {
  appName: "SmogWise AI",
  tagline: "Low-emission routines & cleaner indoor air for Delhi families and communities.",
  skipToContent: "Skip to main content",
  demoModeBadge: "Offline Demo Mode",
  liveModeBadge: "Live Mode",
  staleDataBadge: "Stale Cache",
  nav: {
    home: "Overview",
    dashboard: "Air Dashboard",
    routine: "My Routine",
    healthyHome: "Healthy Home",
    impact: "Impact Lab",
    community: "Community Hub",
    assistant: "AI Assistant",
    settings: "Settings",
  },
  common: {
    selectCity: "Location",
    searchCityPlaceholder: "New Delhi, Delhi, India",
    loading: "Loading data...",
    retry: "Retry",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    confirm: "Confirm",
    close: "Close",
    unavailable: "Unavailable",
    offlineDemoNote: "Running in explicit Offline Demo Mode with deterministic fixture data. No external API credentials required.",
    liveModeNote: "Running in Live Mode with Open-Meteo modelled air quality data and server-verified guardrails.",
    language: "Language",
    english: "English",
    hindi: "हिन्दी (Hindi)",
    privacyNote: "Anonymous household session. No email, name, or street address required.",
    startJourney: "Open Air Dashboard",
    tryDemoCity: "New Delhi — Severe Winter Smog",
    noCitySelected: "Loading New Delhi air conditions, routines, and indoor advice.",
    errorGeneric: "Unable to complete request. Please try again.",
    rateLimited: "Too many requests. Please wait before retrying.",
    sessionExpired: "Your anonymous session expired or was reset.",
    recoverSession: "Start Fresh Session",
  },
  aqi: {
    standardLabel: "Standard: US AQI (Open-Meteo)",
    good: "Good",
    moderate: "Moderate",
    usg: "Unhealthy for Sensitive Groups",
    unhealthy: "Unhealthy",
    veryUnhealthy: "Very Unhealthy",
    hazardous: "Hazardous",
    pm25: "PM2.5 (µg/m³)",
    pm10: "PM10 (µg/m³)",
    modelledDisclaimer: "City-scale modelled air quality estimate, not a street-level regulatory station measurement.",
    severeAdvisory: "Severe air pollution conditions. Avoid strenuous outdoor exertion and keep fixed commitments brief.",
    chartView: "Chart View",
    tableView: "Table View",
  },
  safety: {
    noDiagnosis: "SmogWise AI provides general environmental guidance, not medical diagnosis.",
    urgentMedical: "If anyone experiences serious breathing difficulty, chest pain, or dizziness, seek urgent medical attention.",
    ruleBasedFallback: "Generated using verified rule-based safety templates (AI provider unavailable or offline demo).",
  },
};

export const hi: Dictionary = {
  appName: "SmogWise AI",
  tagline: "दिल्ली के परिवारों और समुदायों के लिए कम-उत्सर्जन दिनचर्या और स्वच्छ घर की हवा।",
  skipToContent: "मुख्य सामग्री पर जाएं",
  demoModeBadge: "ऑफ़लाइन डेमो मोड",
  liveModeBadge: "लाइव मोड",
  staleDataBadge: "पुराना कैश",
  nav: {
    home: "परिचय",
    dashboard: "वायु डैशबोर्ड",
    routine: "मेरी दिनचर्या",
    healthyHome: "स्वस्थ घर",
    impact: "प्रभाव लैब",
    community: "सामुदायिक केंद्र",
    assistant: "AI सहायक",
    settings: "सेटिंग्स",
  },
  common: {
    selectCity: "स्थान",
    searchCityPlaceholder: "नई दिल्ली, दिल्ली, भारत",
    loading: "डेटा लोड हो रहा है...",
    retry: "पुनः प्रयास करें",
    save: "सहेजें",
    cancel: "रद्द करें",
    delete: "हटाएं",
    confirm: "पुष्टि करें",
    close: "बंद करें",
    unavailable: "उपलब्ध नहीं",
    offlineDemoNote: "यह स्पष्ट ऑफ़लाइन डेमो मोड में चल रहा है। किसी बाहरी API कुंजी की आवश्यकता नहीं है।",
    liveModeNote: "यह लाइव मोड में Open-Meteo मॉडल वायु गुणवत्ता डेटा और सर्वर सुरक्षा नियमों के साथ चल रहा है।",
    language: "भाषा",
    english: "English",
    hindi: "हिन्दी",
    privacyNote: "गुमनाम घरेलू सत्र। ईमेल, नाम या घर के पते की आवश्यकता नहीं है।",
    startJourney: "वायु डैशबोर्ड खोलें",
    tryDemoCity: "नई दिल्ली — गंभीर सर्दियों का स्मॉग",
    noCitySelected: "नई दिल्ली की वायु स्थिति, दिनचर्या और घरेलू सलाह लोड हो रही है।",
    errorGeneric: "अनुरोध पूरा नहीं हो सका। कृपया पुनः प्रयास करें।",
    rateLimited: "बहुत अधिक अनुरोध। कृपया प्रतीक्षा करें।",
    sessionExpired: "आपका सत्र समाप्त हो गया है।",
    recoverSession: "नया सत्र शुरू करें",
  },
  aqi: {
    standardLabel: "मानक: US AQI (Open-Meteo)",
    good: "अच्छा",
    moderate: "मध्यम",
    usg: "संवेदनशील समूहों के लिए अस्वस्थ",
    unhealthy: "अस्वस्थ",
    veryUnhealthy: "बहुत अस्वस्थ",
    hazardous: "खतरनाक",
    pm25: "PM2.5 (µg/m³)",
    pm10: "PM10 (µg/m³)",
    modelledDisclaimer: "शहर-स्तरीय मॉडल अनुमान, सड़क-स्तरीय सरकारी स्टेशन माप नहीं।",
    severeAdvisory: "गंभीर वायु प्रदूषण। बाहर कठिन व्यायाम से बचें और आवश्यक यात्रा संक्षिप्त रखें।",
    chartView: "चार्ट दृश्य",
    tableView: "तालिका दृश्य",
  },
  safety: {
    noDiagnosis: "SmogWise AI केवल सामान्य पर्यावरणीय मार्गदर्शन देता है, चिकित्सा निदान नहीं।",
    urgentMedical: "यदि किसी को सांस लेने में गंभीर कठिनाई या सीने में दर्द हो, तो तुरंत चिकित्सा सहायता लें।",
    ruleBasedFallback: "सत्यापित नियम-आधारित सुरक्षा टेम्पलेट्स का उपयोग (AI उपलब्ध नहीं या ऑफ़लाइन डेमो)।",
  },
};

export function getDictionary(lang: Language): Dictionary {
  return lang === "hi" ? hi : en;
}
