"""Static guidance text (same content as the Android app). General horticultural advice,
NOT a diagnosis. Disease-specific management text is only in model/disease_info.json."""

GENERAL_PRACTICES = [
    "Remove the worst affected leaves and put them in the bin (not the compost). Wash hands and tools afterwards.",
    "Water at the base, in the morning, so leaves dry quickly. Avoid overhead watering.",
    "Give plants room and prune for airflow; crowded leaves stay wet longer.",
    "Clear fallen leaves and plant debris, and rotate crops where you can.",
    "Re-check every few days and scan a fresh photo to see whether the problem is spreading.",
    "Avoid over-feeding a stressed plant. Clean new growth is a good sign of recovery.",
]

DAILY_TIPS = [
    "Water at soil level in the morning. Leaves that dry quickly give fungi less chance to start.",
    "Check the undersides of leaves once a week. Many pests and spots start there.",
    "For a good scan, fill the frame with a single leaf in even daylight and keep it in focus.",
    "Wipe pruning tools with rubbing alcohol between plants so you do not carry disease along.",
    "Space plants so air can move between them. Crowded leaves stay wet longer.",
    "Do not compost visibly diseased leaves unless your compost gets properly hot. Bin them instead.",
    "Photograph the same plant once a week. Comparing photos shows whether a problem is spreading.",
]

CARE_TOPICS = [
    ("Watering", "💧", [
        "Water the soil, not the leaves, and do it in the morning.",
        "Check soil moisture with a finger before watering; constantly wet soil harms roots.",
        "Mulch outdoor beds to reduce soil splash onto lower leaves."]),
    ("Light and position", "☀️", [
        "Match the plant to its light needs; weak, stretched growth often means too little light.",
        "Sun-loving crops grown in shade stay damp longer and get more leaf disease."]),
    ("Airflow and spacing", "🍃", [
        "Stake or trellis climbing crops so leaves are off the ground.",
        "Thin or prune crowded growth so air can move through the canopy."]),
    ("Hygiene", "🧼", [
        "Clean tools and hands after touching a diseased plant.",
        "Remove fallen leaves and fruit; many leaf diseases survive in debris.",
        "Do not save seed from plants that were diseased."]),
    ("Weekly check-up", "🔍", [
        "Look at the top and underside of leaves, stems and fruit once a week.",
        "Act at the first spots; early removal and protection work better than late rescue.",
        "Log what you see with a photo and scan it in this app."]),
]

PHOTO_TIPS = [
    "Photograph one leaf, filling most of the frame. The app analyses the centre square.",
    "Put the spotted or damaged area in the centre.",
    "Use daylight. Avoid flash, harsh shadows and strong colour casts.",
    "Hold steady until the leaf is sharp. Blurry photos give unreliable results.",
    "A plain background helps. Keep hands, soil and other plants out of the centre.",
    "The model only knows 94 crop and condition types; anything else may get a wrong guess.",
]
