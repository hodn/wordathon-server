const { nanoid } = require("nanoid");

class Room {
    constructor(playerID) {
        this.ID = nanoid(5);
        this.ownerID = playerID;
        this.players = {};
        this.settings = {
            numberOfRounds: 3,
            numberOfLetters: 12,
            roundDuration: 60,
        };
        this.delayBetweenRounds = 20;
        this.round = 0;
        this.inRound = false;
        this.wordPool = [];
        this.roundEndTime = null;
        this.roundNextStart = null;
        this.roundLetters = [];
        this.roundWordPool = Object.create(null); 
        this.readyPlayers = [];
        this.roundTimer = null;
    }

    // The room is sent to clients over the socket. roundTimer is a Node Timeout with
    // circular references, which makes socket.io's encoder overflow the stack, so
    // leave it out of the serialized room.
    toJSON() {
        const { roundTimer, ...rest } = this;
        return rest;
    }

    startRound() {
        this.round += 1;
        this.roundEndTime = Date.now() + this.settings.roundDuration * 1000;
        this.inRound = true;
        this.roundWordPool = Object.create(null);
        this.readyPlayers = [];
        this.generateLetters();
    }

    restartGame() {
        this.round = 0;
        this.wordPool = [];
        this.readyPlayers = [];
        this.roundWordPool = Object.create(null);

        for (const playerID in this.players) {
            if (this.players[playerID]) {
                this.players[playerID].points = 0;
            }
        }
    }

    endRound() {
        this.roundNextStart = Date.now() + this.delayBetweenRounds * 1000;
        // Deep clone roundWordPool to avoid reference issues
        this.wordPool.push(JSON.parse(JSON.stringify(this.roundWordPool)));
        this.inRound = false; 
        this.readyPlayers = [];
    }

    generateLetters() {
        // Scrabble letter distribution
        const letters = "wheniwasakididhavesaidtherewasntmyfathertoldmesosomepeoplelikesomethingsandotherpeoplelikeotherthingsandwhostosaywhosrightitseemedsoobviousthattherewasnosuchthingasgoodtastethatitwasonlythroughindirectevidencethatirealizedmyfatherwaswrongandthatswhatimgoingtogiveyouhereaproofbyreductioadabsurdumifwestartfromthepremisethattheresnosuchthingasgoodtasteweendupwithconclusionsthatareobviouslyfalseandthereforethepremisemustbewrongwedbetterstartbysayingwhatgoodtasteistheresanarrowsenseinwhichitreferstoaestheticjudgementsandabroaderoneinwhichitreferstopreferencesofanykindthestrongestproofwouldbetoshowthattasteexistsinthenarrowestsensesoimgoingtotalkabouttasteinartyouhavebettertastethanmeiftheartyoulikeisbetterthantheartilikeiftheresnosuchthingasgoodtastethentheresnosuchthingasgoodartbecauseifthereissuchathingasgoodartitseasytotellwhichoftwopeoplehasbettertasteshowthemalotofworksbyartiststheyveneverseenbeforeandaskthemtochoosethebestandwhoeverchoosesthebetterarthasbettertastesoifyouwanttodiscardtheconceptofgoodtasteyoualsohavetodiscardtheconceptofgoodartandthatmeansyouhavetodiscardthepossibilityofpeoplebeinggoodatmakingitwhichmeanstheresnowayforartiststobegoodattheirjobsandnotjustvisualartistsbutanyonewhoisinanysenseanartistyoucanthavegoodactorsornovelistsorcomposersordancerseitheryoucanhavepopularnovelistsbutnotgoodoneswedontrealizehowfarwedhavetogoifwediscardedtheconceptofgoodtastebecausewedontevendebatethemostobviouscasesbutitdoesntjustmeanwecantsaywhichoftwofamouspaintersisbetteritmeanswecantsaythatanypainterisbetterthanarandomlychoseneightyearoldthatwashowirealizedmyfatherwaswrongistartedstudyingpaintinganditwasjustlikeotherkindsofworkiddoneyoucoulddoitwellorbadlyandifyoutriedhardyoucouldgetbetteratitanditwasobviousthatleonardoandbelliniweremuchbetteratitthanmethatgapbetweenuswasnotimaginarytheyweresogoodandiftheycouldbegoodthenartcouldbegoodandtherewassuchathingasgoodtasteafterallnowthativeexplainedhowtoshowthereissuchathingasgoodtasteishouldalsoexplainwhypeoplethinkthereisnttherearetworeasonsoneisthattheresalwayssomuchdisagreementabouttastemostpeoplesresponsetoartisatangleofunexaminedimpulsesistheartistfamousisthesubjectattractiveisthisthesortofarttheyresupposedtolikeisithanginginafamousmuseumorreproducedinabigexpensivebookinpracticemostpeoplesresponsetoartisdominatedbysuchextraneousfactorsandthepeoplewhodoclaimtohavegoodtastearesooftenmistakenthepaintingsadmiredbythesocalledexpertsinonegenerationareoftensodifferentfromthoseadmiredafewgenerationslateritseasytoconcludetheresnothingrealthereatallitsonlywhenyouisolatethisforceforexamplebytryingtopaintandcomparingyourworktobellinisthatyoucanseethatitdoesinfactexisttheotherreasonpeopledoubtthatartcanbegoodisthattheredoesntseemtobeanyroomintheartforthisgoodnesstheargumentgoeslikethisimagineseveralpeoplelookingataworkofartandjudginghowgooditisifbeinggoodartreallyisapropertyofobjectsitshouldbeintheobjectsomehowbutitdoesntseemtobeitseemstobesomethinghappeningintheheadsofeachoftheobserversandiftheydisagreehowdoyouchoosebetweenthemthesolutiontothispuzzleistorealizethatthepurposeofartistoworkonitshumanaudienceandhumanshavealotincommonandtotheextentthethingsanobjectactsuponrespondinthesamewaythatsarguablywhatitmeansfortheobjecttohavethecorrespondingpropertyifeverythingaparticleinteractswithbehavesasiftheparticlehadamassofmthenithasamassofmsothedistinctionbetweenandisnotbinarybutamatterofdegreedependingonhowmuchthesubjectshaveincommonparticlesinteractingwithoneanotherareatonepolebutpeopleinteractingwithartarenotallthewayattheothertheirreactionsarentrandomfarfromitbecausepeoplesresponsestoartarentrandomartcanbedesignedtooperateonpeopleandbegoodorbaddependingonhoweffectivelyitdoessomuchasavaccinecanbeifsomeoneweretalkingabouttheabilityofavaccinetoconferimmunityitwouldseemveryfrivoloustoobjectthatconferringimmunitywasntreallyapropertyofvaccinesbecauseacquiringimmunityissomethingthathappensintheimmunesystemofeachindividualpersonsurepeoplesimmunesystemsvaryandavaccinethatworkedononemightnotworkonanotherbutthatdoesntmakeitmeaninglesstotalkabouttheeffectivenessofavaccinethesituationwithartismessierofcourseyoucantmeasureeffectivenessbysimplytakingavoteasyoudowithvaccinesyouhavetoimaginetheresponsesofsubjectswithadeepknowledgeofartandenoughclarityofmindtobeabletoignoreextraneousinfluenceslikethefameoftheartistandeventhenyoudstillseesomedisagreementpeopledovaryandjudgingartishardespeciallyrecentartthereisdefinitelynotatotalordereitherofworksorofpeoplesabilitytojudgethembutthereisequallydefinitelyapartialorderofbothsowhileitsnotpossibletohaveperfecttasteitispossibletohavegoodtaste";
        const roundLetters = [];
        
        for (let index = 0; index < this.settings.numberOfLetters; index++) {
            roundLetters.push(letters[Math.floor(Math.random() * letters.length)]);
        }

        this.roundLetters = roundLetters;
    }

}

module.exports = Room;