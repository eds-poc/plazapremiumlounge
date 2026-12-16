

/*Allways Vip*/
var DNdbmID = '11446464';
var DNsegment = 'visitor';
var DNcounter = 'counter';
var DNidp = 0;
var DNStep = 0;

DNidp = 0; 
var DNproduct = []; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=GVA', segment: 'gva'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=SAW', segment: 'saw'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=HEL', segment: 'hel'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=DXB', segment: 'dxb'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=DEL', segment: 'del'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=YYZ', segment: 'yyz'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=GRU', segment: 'gru'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=FCO', segment: 'fco'}; 
DNproduct[DNidp++] = {id: 'donotdetect', idbe: 'airport=DFW', segment: 'dfw'}; 



if (typeof DNdbmID != 'undefined' && DNdbmID != null) {
    for (var i = 0; i < DNproduct.length; i++) {
        if (window.location.href.toLowerCase().indexOf('booking.allwaysvip.com') != -1) {
            if (window.location.href.indexOf(DNproduct[i].idbe) != -1) {
                DNsegment = 'intention_' + DNproduct[i].segment;
                break;
            } else {
                DNsegment = 'intention';
            }
        }
        if (window.location.href.indexOf(DNproduct[i].id) != -1) {
            DNsegment = 'airport_' + DNproduct[i].segment;
            break;
        }
    }
}

if(window.location.href.toLowerCase().indexOf('booking.allwaysvip.com/booking/guest-information') != -1){
    DNStep = 2;
}
if (typeof DNdebug != 'undefined' && DNdebug != null) {
    console.log(DNsegment);
} else {
    !(function() {
        if (typeof DNdbmID != 'undefined' && DNdbmID != null) {
            var DNActivityType = 'visit0';
            var DNUnique = '';
            if (DNsegment.indexOf('intention') != -1) {
                DNActivityType = 'micro0';
                DNUnique = ';num=';
            }
            var axel = Math.random() + "";
            var a = axel * 10000000000000;
            var newIFrame = document.createElement('iframe');
            newIFrame.src =
                'https://' + DNdbmID + '.fls.doubleclick.net/activityi;ltd=0;npa=0;src=' +
                DNdbmID + ';type=' + DNActivityType + ';cat=' + DNActivityType +
                ';u1=' + DNsegment +
                ';u27=' + DNcounter +
                ';dc_lat=;dc_rdid=;tag_for_child_directed_treatment=;ord=1' + DNUnique + a + '?';
            newIFrame.width = "0";
            newIFrame.frameBorder = "0";
            newIFrame.height = "0";
            newIFrame.style = "visibility: hidden; display: none; border: medium none;";
            var scriptNode = document.getElementsByTagName("body")[0];
            if (scriptNode) scriptNode.appendChild(newIFrame, scriptNode);
        }
        
            //ADD HOT MICRO
            if (DNStep == 2) {
                var DNActivityType;
                var DNUnique;
                DNActivityType = 'hot_m0';
                DNUnique = ';num=';
                var axel = Math.random() + "";
                var a = axel * 10000000000000;
                var newIFrame = document.createElement('iframe');
                newIFrame.src = 'https://' + DNdbmID + '.fls.doubleclick.net/activityi;ltd=0;npa=0;src=' + DNdbmID + ';type=' + DNActivityType + ';cat=' + DNActivityType + ';dc_lat=;dc_rdid=;tag_for_child_directed_treatment=;ord=1' + DNUnique + a + '?';
                newIFrame.width = "0";
                newIFrame.frameBorder = "0";
                newIFrame.height = "0";
                newIFrame.style = "visibility: hidden; display: none; border: medium none;";
                var scriptNode = document.getElementsByTagName("body")[0];
                if (scriptNode) scriptNode.appendChild(newIFrame, scriptNode);
            }
    })();
}