export type LanguageKey =
  | 'hinglish'
  | 'tanglish'
  | 'telugu'
  | 'kannada'
  | 'malayalam'
  | 'marathi'
  | 'bengali'
  | 'english';

export interface LanguageConfig {
  key: LanguageKey;
  label: string;
  nativeTag: string;
  speechLang: string;
  demoTranscript: string;
  bargeInTranscript: string;
  firstAid: {
    TRAUMA: {
      spoken: string;
      dos: string[];
      donts: string[];
    };
    ICU: {
      spoken: string;
      dos: string[];
      donts: string[];
    };
    GENERAL: {
      spoken: string;
      dos: string[];
      donts: string[];
    };
  };
}

export const LANGUAGES: Record<LanguageKey, LanguageConfig> = {
  hinglish: {
    key: 'hinglish',
    label: 'Hinglish (Hindi + English)',
    nativeTag: 'हिन्दी / EN',
    speechLang: 'hi-IN',
    demoTranscript:
      'Hello, main Rajesh bol raha hoon, phone 9876543210. MG Road pe accident hua hai, patient ko chest pain aur heavy bleeding hai.',
    bargeInTranscript:
      'Ruko! Patient abhi unconscious ho gaya hai aur cardiac arrest symptoms hain — urgent ICU aur ALS ambulance bhejo!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Shant rahiye, Vani ambulance raaste mein hai. Saaf kapde se bleeding par seedha pressure rakhiye. Patient ko paani bilkul mat dijiye aur gardan mat hilaiye.',
        dos: [
          'Saaf kapde se bleeding par lagataar seedha pressure rakhein',
          'Patient ko garam rakhein aur baat karte rahein',
        ],
        donts: [
          'Patient ko paani ya kuch bhi khane-peene ko bilkul mat dein',
          'Gardan ya peeth ko mat hilayein (spinal injury risk)',
        ],
      },
      ICU: {
        spoken:
          'Patient ko seedha litaiye aur tight kapde dheele kar dijiye. Agar saans nahi chal rahi toh chest ke beech mein tez compression shuru karein. Ambulance aa rahi hai.',
        dos: [
          'Patient ko flat litayein, collar aur belt dheeli karein',
          'Saans band hone par 100–120/min chest compressions (CPR) dein',
        ],
        donts: [
          'Unconscious patient ke muh mein paani ya dawa mat daalein',
          'Patient ke aas-paas bheed mat jama hone dein',
        ],
      },
      GENERAL: {
        spoken:
          'Patient ko aaram se bithaiye aur ambulance aane tak unke paas rahiye.',
        dos: ['Patient ko surakshit jagah par aaram se bithayein'],
        donts: ['Bina doctor ki salah koi painkiller mat dein'],
      },
    },
  },
  tanglish: {
    key: 'tanglish',
    label: 'Tanglish (Tamil + English)',
    nativeTag: 'தமிழ் / EN',
    speechLang: 'ta-IN',
    demoTranscript:
      'Vanakkam, en peru Karthik, number 9840123456. MG Road bus stop kitta patient-ku severe breathing problem and sudden collapse aagiduchu, urgent ICU venum!',
    bargeInTranscript:
      'Nillunga! Patient ippo unconscious aagitaru, heavy bleeding kooda irukku — udane Trauma ICU + ALS anuppunga!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Bayapadadheenga, Vani ambulance vandhuttu irukku. Suthamana thuni vechu bleeding-la direct pressure kudunga. Thanni kudukaadheenga.',
        dos: [
          'Suthamana thuni vechu bleeding mela firm pressure kudunga',
          'Patient-a asaiyaama calm-a vechukkonga',
        ],
        donts: [
          'Patient-ku thanni alladhu edhuvum kudukaadheenga',
          'Kazhutthu alladhu mudhugai asakkaadheenga',
        ],
      },
      ICU: {
        spoken:
          'Patient-a flat-a padukka veinga, tight dress loose pannunga. Moochu illaina chest center-la continuous CPR compressions start pannunga.',
        dos: [
          'Patient-a flat surface-la padukka vechu airflow open pannunga',
          'Moochu ninnal chest center-la 100–120/min CPR pannunga',
        ],
        donts: [
          'Unconscious patient vaayila thanni oothaadheenga',
          'Kootam serkkaadheenga — kaathu vara vidunga',
        ],
      },
      GENERAL: {
        spoken: 'Patient-a safe-a ukkaara veinga, Vani ambulance seekiram varum.',
        dos: ['Patient-a calm-a safe place-la ukkaara veinga'],
        donts: ['Self-medication edhuvum kudukaadheenga'],
      },
    },
  },
  telugu: {
    key: 'telugu',
    label: 'Telugu / Tenglish',
    nativeTag: 'తెలుగు / EN',
    speechLang: 'te-IN',
    demoTranscript:
      'Hello, naa peru Suresh, phone 9848012345. MG Road daggara accident ayindi, patient ki chest pain mariyu heavy bleeding undi, urgent ambulance pampandi!',
    bargeInTranscript:
      'Aagandi! Patient ipude unconscious ayyaru, breathing stop avuthondi — urgent ICU + ALS pampandi!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Kangaru padakandi, Vani ambulance vasthondi. Clean cloth tho bleeding meeda direct pressure pettandi. Neellu assalu ivvakandi.',
        dos: [
          'Clean cloth tho bleeding meeda continuous direct pressure pettandi',
          'Patient ni kadalakunda safe ga unchandi',
        ],
        donts: [
          'Patient ki neellu leda aaharam assalu ivvakandi',
          'Meda leda vennu mukha kadilinchakandi',
        ],
      },
      ICU: {
        spoken:
          'Patient ni flat ga padukobettandi, tight clothes loose cheyandi. Breathing lekapothe chest madhyalo CPR compressions start cheyandi.',
        dos: [
          'Flat ga padukobetti collar & belt loose cheyandi',
          'Pulse/breathing lekapothe continuous CPR compressions ivvandi',
        ],
        donts: [
          'Unconscious patient norulo neellu poyakandi',
          'Patient chuttu janalu cherakunda chudandi',
        ],
      },
      GENERAL: {
        spoken: 'Patient ni rest lo unchandi, ambulance thondaralo vasthundi.',
        dos: ['Patient ni cool, safe place lo kurchobettandi'],
        donts: ['Doctor advice lekunda tablets ivvakandi'],
      },
    },
  },
  kannada: {
    key: 'kannada',
    label: 'Kannada / Kanglish',
    nativeTag: 'ಕನ್ನಡ / EN',
    speechLang: 'kn-IN',
    demoTranscript:
      'Namaskara, nanna hesaru Arjun, phone 9900112233. MG Road hatra accident aagide, patient-ge chest pain mattu heavy bleeding ide, urgent ambulance kalisi!',
    bargeInTranscript:
      'Nilli! Patient eega unconscious aagiddare, breathing problem jaasti aagide — immediate ICU bed beku!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Ghabari aagbedi, Vani ambulance baruttide. Clean batte inda bleeding mele direct pressure hakiri. Neeru kodabedi.',
        dos: [
          'Clean batte inda bleeding mele niranthara pressure hakiri',
          'Patient-anna halladisade shantavagi ittukolli',
        ],
        donts: [
          'Patient-ge neeru athava yavude aahara kodabedi',
          'Kuttige athava bennanna alladisabedi',
        ],
      },
      ICU: {
        spoken:
          'Patient-anna flat aagi malagisi, tight batte loose maadi. Usirata illadiddare chest madhyadalli CPR compressions shuru maadi.',
        dos: [
          'Flat aagi malagisi, gaali baruvante maadi',
          'Usirata nintare 100–120/min CPR compressions kodi',
        ],
        donts: [
          'Unconscious patient bayige neeru hakabedi',
          'Gumpu serabedi',
        ],
      },
      GENERAL: {
        spoken: 'Patient-anna aaramavagi koorisi, ambulance bega baruttade.',
        dos: ['Patient-anna surakshitavagi koorisi'],
        donts: ['Swanta aushadhi kodabedi'],
      },
    },
  },
  malayalam: {
    key: 'malayalam',
    label: 'Malayalam / Manglish',
    nativeTag: 'മലയാളം / EN',
    speechLang: 'ml-IN',
    demoTranscript:
      'Hello, ente peru Vivek, phone 9447012345. MG Road-il accident undayi, patient-inu severe chest pain-um heavy bleeding-um undu, urgent ambulance ayakkuka!',
    bargeInTranscript:
      'Nirthu! Patient ippol unconscious aayi, breathing nikkukayanu — udane ICU + ALS venam!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Pedikkenda, Vani ambulance varunnundu. Clean thuni vechu bleeding-il direct pressure kodukkuka. Vellam kodukkaruthu.',
        dos: [
          'Clean thuni vechu bleeding-il continuous pressure pidikkuka',
          'Patient-ine anakkathae shanthamakki nirttuka',
        ],
        donts: [
          'Patient-inu vellamo bhakshanamo kodukkaruthu',
          'Kazhuthum naduvum anakkathae sookshikkuka',
        ],
      },
      ICU: {
        spoken:
          'Patient-ine flat aayi kidathuka, tight dress loose cheyyuka. Shwasam illenkil chest center-il CPR compressions thudanguka.',
        dos: [
          'Flat aayi kidathi shudha vayu labhikkunnathu urappakkuka',
          'Shwasam illenkil 100–120/min CPR compressions nalkuka',
        ],
        donts: ['Unconscious patient-inu vellam ozhikkaruthu', 'Aalkkoottam ozhivakkuka'],
      },
      GENERAL: {
        spoken: 'Patient-ine surakshithamayi iruthuka, ambulance udan ethum.',
        dos: ['Patient-ine shanthamayi iruthuka'],
        donts: ['Doctor nirdesham illathe marunnu kodukkaruthu'],
      },
    },
  },
  marathi: {
    key: 'marathi',
    label: 'Marathi / Minglish',
    nativeTag: 'मराठी / EN',
    speechLang: 'mr-IN',
    demoTranscript:
      'Namaskar, majhe naav Rohan, phone 9820112233. MG Road var accident jhala aahe, patient la chest pain aani heavy bleeding aahe, tatkal ambulance pathva!',
    bargeInTranscript:
      'Thamba! Patient atta unconscious jhala aahe aani breathing thambali aahe — tatkal ICU bed pahije!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Ghabru naka, Vani ambulance yet aahe. Swachha kapadyane bleeding var seedha daab theva. Paani bilkul deu naka.',
        dos: [
          'Swachha kapadyane raktastravavar satat daab theva',
          'Patient la shant theva aani halvu naka',
        ],
        donts: [
          'Patient la paani kinva kahi khayala deu naka',
          'Maan kinva path halvu naka',
        ],
      },
      ICU: {
        spoken:
          'Patient la saral zopva aani kapde sail kara. Shwas nasel tar chhatichya madhyabhagi CPR compressions suru kara.',
        dos: [
          'Patient la saral zopvun hava khelati theva',
          'Shwas naslyas 100–120/min CPR compressions dya',
        ],
        donts: ['Beshuddha patient la paani paju naka', 'Gardi karu naka'],
      },
      GENERAL: {
        spoken: 'Patient la aaramat basva, ambulance lavkar pochate.',
        dos: ['Patient la surakshit thikani basva'],
        donts: ['Doctor sallyashivay aushadh deu naka'],
      },
    },
  },
  bengali: {
    key: 'bengali',
    label: 'Bengali / Bonglish',
    nativeTag: 'বাংলা / EN',
    speechLang: 'bn-IN',
    demoTranscript:
      'Nomoshkar, amar naam Sourav, phone 9830012345. MG Road-e accident hoyeche, patient-er chest pain aar heavy bleeding hocche, urgent ambulance pathan!',
    bargeInTranscript:
      'Thaman! Patient ekhon unconscious hoye geche aar breathing bondho hocche — tatkhonik ICU dorkar!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Bhoy paben na, Vani ambulance ashche. Porishkar kapor diye bleeding-er upor direct pressure rakhun. Jol ekdom deben na.',
        dos: [
          'Porishkar kapor diye bleeding-e shokto pressure dhore rakhun',
          'Patient-ke shanto rakhun ebong noraben na',
        ],
        donts: [
          'Patient-ke jol ba kono khabar ekdom deben na',
          'Ghar ba pith noraben na',
        ],
      },
      ICU: {
        spoken:
          'Patient-ke shoja kore shoiye din, tight jama dheela korun. Shwash na thakle buker majhkhane CPR compressions shuru korun.',
        dos: [
          'Shoja shoiye din ebong batash cholar byabostha korun',
          'Shwash bondho hole 100–120/min CPR compressions din',
        ],
        donts: ['Ogyan patient-er mukhe jol deben na', 'Bhir korben na'],
      },
      GENERAL: {
        spoken: 'Patient-ke nirapod jaygay boshiye rakhun, ambulance asche.',
        dos: ['Patient-ke aaram kore boshiye rakhun'],
        donts: ['Daktar chara kono oshudh deben na'],
      },
    },
  },
  english: {
    key: 'english',
    label: 'English (India)',
    nativeTag: 'ENGLISH',
    speechLang: 'en-IN',
    demoTranscript:
      'Hello, my name is Priya, phone 9811223344. There has been a road accident on MG Road; the patient has severe chest pain and heavy bleeding.',
    bargeInTranscript:
      'Hold on! The patient just became unconscious with suspected cardiac arrest — we need an ICU bay and ALS immediately!',
    firstAid: {
      TRAUMA: {
        spoken:
          'Stay calm, Vani ambulance is on the way. Apply firm direct pressure to the bleeding with a clean cloth. Do not give water or move the neck.',
        dos: [
          'Apply firm, continuous direct pressure on bleeding with clean cloth',
          'Keep the patient warm, still, and verbally responsive',
        ],
        donts: [
          'Do NOT give water, food, or oral medication',
          'Do NOT move the head, neck, or spine',
        ],
      },
      ICU: {
        spoken:
          'Lay the patient flat on their back and loosen tight clothing. If not breathing normally, begin chest compressions at 100 to 120 per minute.',
        dos: [
          'Lay patient flat, loosen collar/belt, ensure open airway',
          'Start hands-only CPR (100–120 compressions/min) if unresponsive & not breathing',
        ],
        donts: [
          'Do NOT pour water into an unconscious patient’s mouth',
          'Do NOT crowd around the patient',
        ],
      },
      GENERAL: {
        spoken: 'Keep the patient seated safely until Vani paramedics arrive.',
        dos: ['Keep patient calm and seated in a safe area'],
        donts: ['Do NOT administer unprescribed medication'],
      },
    },
  },
};

export const LANGUAGE_LIST: LanguageConfig[] = Object.values(LANGUAGES);
